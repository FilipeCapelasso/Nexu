/** Processo isolado da voz: instala o modelo (download verificado), escuta o chamado e transcreve. Sem acesso ao resto do app. */
import path from 'node:path';
import { net } from 'electron';
import { Ear } from '../core/ear';
import { installVoice } from '../core/voice-install';
import { VOICE_MODEL } from '../core/voice-model';

type In = { type: 'install'; dir: string } | { type: 'transcribe'; dir: string; id: number; sampleRate: number; samples: Float32Array } | { type: 'listen'; dir: string; vad: string } | { type: 'feed'; samples: Float32Array } | { type: 'deaf' } | { type: 'open'; ms: number } | { type: 'mute'; on: boolean };
const port = (process as any).parentPort as { postMessage(m: unknown): void; on(e: 'message', f: (e: { data: In }) => void): void };

let rec: any, recDir = '', ear: Ear | null = null, vad: any;
function transcribe(dir: string, sampleRate: number, samples: Float32Array): string {
  const sherpa = require('sherpa-onnx');
  if (!rec || recDir !== dir) {
    const f = (n: string) => path.join(dir, n);
    rec = sherpa.createOfflineRecognizer({ modelConfig: { whisper: { encoder: f('base-encoder.int8.onnx'), decoder: f('base-decoder.int8.onnx'), language: 'pt', task: 'transcribe', tailPaddings: 300 }, tokens: f('base-tokens.txt'), numThreads: 1, provider: 'cpu', debug: 0 } });
    recDir = dir;
  }
  const s = rec.createStream();
  try { s.acceptWaveform(sampleRate, samples); rec.decode(s); return String(rec.getResult(s).text ?? '').trim(); } finally { s.free?.(); }
}
function listen(dir: string, model: string) {
  const sherpa = require('sherpa-onnx'); vad?.free?.();
  vad = sherpa.createVad({ sileroVad: { model, threshold: 0.5, minSilenceDuration: 0.55, minSpeechDuration: 0.12, maxSpeechDuration: 60, windowSize: 512 }, tenVad: { model: '', threshold: 0.5, minSilenceDuration: 0.5, minSpeechDuration: 0.25, maxSpeechDuration: 20, windowSize: 256 }, sampleRate: 16000, numThreads: 1, provider: 'cpu', debug: 0, bufferSizeInSeconds: 70 });
  // Os trechos ficam no Ear; os do detector são descartados para não ocupar memória.
  ear = new Ear({ speech: (f) => { vad.acceptWaveform(f); const on = vad.isDetected(); while (!vad.isEmpty()) vad.pop(); return !!on; }, transcribe: (s) => transcribe(dir, 16000, s), emit: (e) => port.postMessage({ type: 'ear', event: e }) });
  // Aquece o modelo para o primeiro chamado não demorar.
  transcribe(dir, 16000, new Float32Array(8000)); port.postMessage({ type: 'listening' });
}
port.on('message', ({ data: m }) => {
  if (m.type === 'install') { installVoice(m.dir, VOICE_MODEL, (u) => net.fetch(u), (value) => port.postMessage({ type: 'progress', value })).then(() => port.postMessage({ type: 'installed' }), (e) => port.postMessage({ type: 'failed', error: e instanceof Error ? e.message : String(e) })); return; }
  try {
    if (m.type === 'listen') listen(m.dir, m.vad); else if (m.type === 'feed') ear?.feed(m.samples); else if (m.type === 'deaf') { ear = null; vad?.free?.(); vad = null; } else if (m.type === 'open') ear?.open(m.ms); else if (m.type === 'mute') ear?.mute(m.on);
    else port.postMessage({ type: 'text', id: m.id, text: transcribe(m.dir, m.sampleRate, m.samples) });
  } catch (e) { const error = e instanceof Error ? e.message : String(e); if (m.type === 'transcribe') port.postMessage({ type: 'error', id: m.id, error }); else { ear = null; port.postMessage({ type: 'ear-failed', error }); } }
});

/** Processo isolado da voz: instala o modelo (download verificado) e transcreve. Sem acesso ao resto do app. */
import path from 'node:path';
import { net } from 'electron';
import { installVoice } from '../core/voice-install';
import { VOICE_MODEL } from '../core/voice-model';

type In = { type: 'install'; dir: string } | { type: 'transcribe'; dir: string; id: number; sampleRate: number; samples: Float32Array };
const port = (process as any).parentPort as { postMessage(m: unknown): void; on(e: 'message', f: (e: { data: In }) => void): void };

let rec: any, recDir = '';
function transcribe(dir: string, sampleRate: number, samples: Float32Array): string {
  const sherpa = require('sherpa-onnx');
  if (!rec || recDir !== dir) {
    const f = (n: string) => path.join(dir, n);
    rec = sherpa.createOfflineRecognizer({ modelConfig: { whisper: { encoder: f('base-encoder.int8.onnx'), decoder: f('base-decoder.int8.onnx'), language: 'pt', task: 'transcribe', tailPaddings: -1 }, tokens: f('base-tokens.txt'), numThreads: 1, provider: 'cpu', debug: 0 } });
    recDir = dir;
  }
  const s = rec.createStream();
  try { s.acceptWaveform(sampleRate, samples); rec.decode(s); return String(rec.getResult(s).text ?? '').trim(); } finally { s.free?.(); }
}

port.on('message', ({ data: m }) => {
  if (m.type === 'install') installVoice(m.dir, VOICE_MODEL, (u) => net.fetch(u), (value) => port.postMessage({ type: 'progress', value })).then(() => port.postMessage({ type: 'installed' }), (e) => port.postMessage({ type: 'failed', error: e instanceof Error ? e.message : String(e) }));
  else { try { port.postMessage({ type: 'text', id: m.id, text: transcribe(m.dir, m.sampleRate, m.samples) }); } catch (e) { port.postMessage({ type: 'error', id: m.id, error: e instanceof Error ? e.message : String(e) }); } }
});

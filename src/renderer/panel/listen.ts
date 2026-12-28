import { call } from './api';
/** Microfone da escuta contínua. O som vai só para o processo de voz deste computador e não é gravado. */
let ctx: AudioContext | null = null, stream: MediaStream | null = null, turn = 0;
export async function listenOn() {
  if (ctx) return; const mine = ++turn;
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true, autoGainControl: true } });
    if (mine !== turn) { s.getTracks().forEach((t) => t.stop()); return; }
    stream = s; const c = (ctx = new AudioContext({ sampleRate: 16000 })); await c.audioWorklet.addModule('./ear-worklet.js'); if (ctx !== c) return;
    const node = new AudioWorkletNode(c, 'nexus-ear', { numberOfOutputs: 0 }); node.port.onmessage = (e) => { void call('voice.stream', e.data as Float32Array).catch(() => { /* pausado no meio do bloco */ }); };
    c.createMediaStreamSource(s).connect(node); await c.resume();
    s.getAudioTracks()[0]!.onended = () => { if (stream === s) { listenOff(); void call('voice.failed', 'O microfone foi desconectado.'); } };
  } catch { if (mine === turn) { listenOff(); void call('voice.failed', 'O microfone não abriu. Confira em Configurações do Windows, Privacidade, Microfone.'); } }
}
export function listenOff() { turn++; stream?.getTracks().forEach((t) => t.stop()); stream = null; void ctx?.close(); ctx = null; }
/** Duas notas curtas: "estou ouvindo". */
export function chime() {
  const c = new AudioContext(); [660, 990].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * 0.09; o.type = 'sine'; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.07, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.25); });
  setTimeout(() => void c.close(), 600);
}

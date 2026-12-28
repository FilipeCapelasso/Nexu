import { call } from './api';
const TARGET = 16000, MAX_S = 45;
/** Aperte para falar: o microfone abre ao pressionar e fecha ao soltar. */
export class PushToTalk {
  private rec: MediaRecorder | null = null; private stream: MediaStream | null = null; private chunks: Blob[] = []; private want = false; private timer = 0;
  async start() {
    if (this.want) return; this.want = true;
    try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, noiseSuppression: true, echoCancellation: true } }); }
    catch { this.want = false; throw new Error('O microfone não abriu. Confira em Configurações do Windows, Privacidade, Microfone.'); }
    if (!this.want) { this.release(); return; }
    this.chunks = []; this.rec = new MediaRecorder(this.stream); this.rec.ondataavailable = (e) => { if (e.data.size) this.chunks.push(e.data); }; this.rec.start();
    this.timer = window.setTimeout(() => this.rec?.state === 'recording' && this.rec.stop(), MAX_S * 1000);
    void call('ui.listening', true);
  }
  private release() { clearTimeout(this.timer); this.stream?.getTracks().forEach((t) => t.stop()); this.stream = null; this.rec = null; }
  async stop(): Promise<string> {
    this.want = false; const rec = this.rec; void call('ui.listening', false); if (!rec) { this.release(); return ''; }
    await new Promise<void>((ok) => { if (rec.state === 'inactive') { ok(); return; } rec.onstop = () => ok(); rec.stop(); }); this.release();
    const raw = await new Blob(this.chunks).arrayBuffer(); if (raw.byteLength < 1500) return '';
    const ctx = new AudioContext(); try {
      const b = await ctx.decodeAudioData(raw); if (b.duration < 0.35) return '';
      const off = new OfflineAudioContext(1, Math.ceil(b.duration * TARGET), TARGET); const s = off.createBufferSource(); s.buffer = b; s.connect(off.destination); s.start();
      return await call<string, 'voice.transcribe'>('voice.transcribe', { sampleRate: TARGET, samples: (await off.startRendering()).getChannelData(0) });
    } finally { void ctx.close(); }
  }
}
type V = 'rest' | 'a' | 'e' | 'o' | 'm';
const VIS: Record<string, V> = { a: 'a', á: 'a', à: 'a', â: 'a', ã: 'a', e: 'e', é: 'e', ê: 'e', i: 'e', í: 'e', o: 'o', ó: 'o', ô: 'o', õ: 'o', u: 'o', ú: 'o', m: 'm', b: 'm', p: 'm' };
let mouth = 0;
/** Tira a formatação que não faz sentido em voz alta. */
export const spoken = (t: string) => t.replace(/```[\s\S]*?```/g, ' (mostrei o código na tela) ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/https?:\/\/(\S+)/g, 'um endereço na tela').replace(/^[\s>#*-]+/gm, '').replace(/[*_`|]/g, '').replace(/\p{Extended_Pictographic}/gu, '').replace(/\n{2,}/g, '. ').trim();
export const canSpeak = () => speechSynthesis.getVoices().some((v) => v.localService && v.lang.toLowerCase().startsWith('pt'));
/** Usa só vozes instaladas no computador: o texto não sai da máquina. */
export function speak(text: string) {
  stopSpeaking(); const voice = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith('pt')).sort((a, b) => Number(b.lang === 'pt-BR') - Number(a.lang === 'pt-BR'))[0];
  // Sem voz instalada, avisa que "terminou" para a conversa por voz continuar.
  if (!voice) { void call('ui.speaking', { on: true, viseme: 'rest' }).then(() => call('ui.speaking', { on: false, viseme: 'rest' })); return; }
  const u = new SpeechSynthesisUtterance(spoken(text).slice(0, 1500)); u.voice = voice; u.lang = voice.lang; u.rate = 1.05;
  const say = (word: string) => { clearInterval(mouth); const seq = [...word.toLowerCase()].flatMap((c) => (VIS[c] ? [VIS[c]] : [])); let i = 0; const next = () => { const v = seq[i++]; void call('ui.speaking', { on: true, viseme: v ?? 'rest' }); if (!v) clearInterval(mouth); }; next(); mouth = window.setInterval(next, 95); };
  u.onstart = () => say('a'); u.onboundary = (e) => { if (e.name === 'word') say(u.text.slice(e.charIndex, e.charIndex + (e.charLength || 6))); }; u.onend = u.onerror = () => { clearInterval(mouth); void call('ui.speaking', { on: false, viseme: 'rest' }); };
  speechSynthesis.speak(u);
}
export function stopSpeaking() { if (speechSynthesis.speaking || speechSynthesis.pending) { speechSynthesis.cancel(); clearInterval(mouth); void call('ui.speaking', { on: false, viseme: 'rest' }); } }

/**
 * Escuta contínua, toda local. Um detector de voz leve (Silero) fica atento; só quando alguém fala o Whisper transcreve o primeiro
 * segundo e meio. Sem o chamado, o trecho é descartado aqui mesmo: não sai deste processo, não vai para registro nem para a rede.
 */
import { wakeCall } from './wake';
export const RATE = 16000; const FRAME = 512, HEAD = Math.round(RATE * 1.5), PRE = Math.round(RATE * 0.4), MAX = RATE * 25;
export interface EarDeps { speech: (frame: Float32Array) => boolean; transcribe: (samples: Float32Array) => string; emit: (e: EarEvent) => void; now?: () => number }
export type EarEvent = { type: 'wake' } | { type: 'command'; text: string } | { type: 'silence' };
export class Ear {
  private rest = new Float32Array(0); private pre: Float32Array[] = []; private buf: Float32Array[] = []; private len = 0; private talking = false; private phase: 'idle' | 'head' | 'command' | 'ignore' = 'idle'; private openUntil = 0; private muted = false; private woke = false; private now: () => number;
  constructor(private d: EarDeps) { this.now = d.now ?? Date.now; }
  /** Depois do chamado, por alguns segundos, aceita a próxima frase sem repetir a palavra. */
  open(ms: number) { this.openUntil = this.now() + ms; }
  close() { this.openUntil = 0; }
  /** Enquanto o Nexus fala, ele não escuta a si mesmo. */
  mute(on: boolean) { this.muted = on; if (on) this.clear(); }
  private clear() { this.buf = []; this.len = 0; this.pre = []; this.talking = false; this.phase = 'idle'; this.woke = false; }
  private take() { const o = new Float32Array(this.len); let i = 0; for (const b of this.buf) { o.set(b, i); i += b.length; } return o; }
  feed(chunk: Float32Array) {
    if (this.muted) return; const all = new Float32Array(this.rest.length + chunk.length); all.set(this.rest); all.set(chunk, this.rest.length); let i = 0;
    for (; i + FRAME <= all.length; i += FRAME) this.frame(all.slice(i, i + FRAME)); this.rest = all.slice(i);
    if (this.openUntil && !this.talking && this.now() > this.openUntil) { this.openUntil = 0; this.d.emit({ type: 'silence' }); }
  }
  private frame(f: Float32Array) {
    const on = this.d.speech(f);
    if (!this.talking) {
      this.pre.push(f); if (this.pre.length * FRAME > PRE) this.pre.shift(); if (!on) return;
      this.talking = true; this.woke = false; this.buf = this.pre; this.len = this.buf.length * FRAME; this.pre = []; this.phase = this.now() < this.openUntil ? 'command' : 'head'; return;
    }
    if (this.phase !== 'ignore') { this.buf.push(f); this.len += FRAME; }
    if (this.phase === 'head' && (this.len >= HEAD + PRE || !on)) this.check(!on);
    if (on && this.len < MAX) return;
    if (this.phase === 'command') { const text = this.d.transcribe(this.take()).trim(), rest = wakeCall(text), said = this.woke ? rest ?? text : rest ?? text; this.openUntil = 0; const junk = /^[\W_]*$|^(legendas? (pela|por)|obrigado por assistir|inscreva-se)/i.test(said); this.d.emit(junk && !this.woke ? { type: 'silence' } : { type: 'command', text: junk ? '' : said }); }
    this.buf = []; this.len = 0; this.woke = false; this.phase = on ? 'ignore' : 'idle'; if (!on) this.talking = false;
  }
  private check(ended: boolean) {
    const call = wakeCall(this.d.transcribe(this.take())); if (call === null) { this.buf = []; this.len = 0; this.phase = 'ignore'; return; }
    this.woke = true; this.d.emit({ type: 'wake' }); this.phase = 'command'; if (ended && !call) { this.d.emit({ type: 'command', text: '' }); this.buf = []; this.len = 0; this.phase = 'ignore'; }
  }
}

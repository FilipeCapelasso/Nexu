import { utilityProcess, type UtilityProcess } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { VoiceStatus, WakeStatus } from '../shared/contract';
import type { EarEvent } from '../core/ear';
import { VOICE_MODEL } from '../core/voice-model';

export class Voice {
  private proc: UtilityProcess | null = null; private seq = 0;
  private waiting = new Map<number, { ok: (t: string) => void; no: (e: Error) => void }>();
  private installing = false; private progress = 0; private error: string | null = null; private idle?: NodeJS.Timeout;
  wake: WakeStatus = { on: false, hearing: false, error: null }; private wantEar = false;
  constructor(private dir: string, private worker: string, private vad: string, private changed: () => void, private onEar: (e: EarEvent) => void) {}
  /** Liga ou desliga a escuta do chamado. O som chega da janela do painel e não é gravado. */
  listen(on: boolean) {
    if (on === this.wantEar && (on ? this.proc : true)) return; this.wantEar = on;
    if (!on) { this.proc?.postMessage({ type: 'deaf' }); this.wake = { on: false, hearing: false, error: this.wake.error }; this.changed(); return; }
    clearTimeout(this.idle); this.wake = { on: false, hearing: false, error: null }; this.start().postMessage({ type: 'listen', dir: this.dir, vad: this.vad }); this.changed();
  }
  feed(samples: Float32Array) { if (this.wantEar) this.proc?.postMessage({ type: 'feed', samples }); }
  open(ms: number) { this.proc?.postMessage({ type: 'open', ms }); }
  mute(on: boolean) { this.proc?.postMessage({ type: 'mute', on }); }
  fail(error: string) { this.wantEar = false; this.proc?.postMessage({ type: 'deaf' }); this.wake = { on: false, hearing: false, error }; this.changed(); }
  status(): VoiceStatus { return { installed: VOICE_MODEL.files.every((f) => fs.existsSync(path.join(this.dir, f))), installing: this.installing, progress: this.progress, error: this.error, sizeMb: Math.round(VOICE_MODEL.bytes / 1e6) }; }
  private start() {
    if (this.proc) return this.proc;
    const p = utilityProcess.fork(this.worker, [], { serviceName: 'nexus-voz', stdio: 'ignore' });
    p.on('message', (m: any) => {
      if (m.type === 'listening') { this.wake = { on: true, hearing: false, error: null }; this.changed(); }
      else if (m.type === 'ear') { if (this.wantEar) this.onEar(m.event); }
      else if (m.type === 'ear-failed') this.fail('A escuta parou: ' + String(m.error).slice(0, 160));
      else if (m.type === 'progress') { this.progress = m.value; this.changed(); }
      else if (m.type === 'installed') { this.installing = false; this.progress = 1; this.changed(); }
      else if (m.type === 'failed') { this.installing = false; this.error = m.error; this.changed(); }
      else { const w = this.waiting.get(m.id); this.waiting.delete(m.id); if (m.type === 'text') w?.ok(m.text); else w?.no(new Error(m.error)); }
    });
    p.on('exit', () => { if (this.proc !== p) return; this.proc = null; if (this.installing) { this.installing = false; this.error = 'A instalação da voz foi interrompida.'; } for (const w of this.waiting.values()) w.no(new Error('O módulo de voz parou. Tente de novo.')); this.waiting.clear(); if (this.wantEar) { this.wantEar = false; this.wake = { on: false, hearing: false, error: 'O módulo de voz parou.' }; } this.changed(); });
    return (this.proc = p);
  }
  install() { if (this.installing) return; this.installing = true; this.progress = 0; this.error = null; this.start().postMessage({ type: 'install', dir: this.dir }); this.changed(); }
  stop() { const p = this.proc; this.proc = null; this.wantEar = false; this.wake = { on: false, hearing: false, error: null }; p?.kill(); this.installing = false; for (const w of this.waiting.values()) w.no(new Error('Transcrição interrompida.')); this.waiting.clear(); fs.rmSync(this.dir + '.parcial', { recursive: true, force: true }); this.changed(); }
  remove() { this.stop(); fs.rmSync(this.dir, { recursive: true, force: true }); this.changed(); }
  transcribe(sampleRate: number, samples: Float32Array): Promise<string> {
    if (!this.status().installed) return Promise.reject(new Error('Instale o módulo de voz em Ajustes antes de falar.'));
    clearTimeout(this.idle);
    const id = ++this.seq, p = this.start();
    return new Promise<string>((ok, no) => { this.waiting.set(id, { ok, no }); p.postMessage({ type: 'transcribe', dir: this.dir, id, sampleRate, samples }); })
      // O modelo ocupa memória; depois de 5 min sem uso o processo é encerrado.
      .finally(() => { this.idle = setTimeout(() => { if (!this.waiting.size && !this.installing && !this.wantEar) { const q = this.proc; this.proc = null; q?.kill(); } }, 5 * 60_000); });
  }
}

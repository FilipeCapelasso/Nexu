/** Lê os avisos que o Claude Code deixa na pasta do Nexus. Cada arquivo é apagado assim que é lido. */
import fs from 'node:fs';
import path from 'node:path';
import { parseNotice, type Notice } from '../core/hooks';
export class Notices {
  private timer: NodeJS.Timeout | null = null; private last = new Map<string, number>();
  constructor(private dir: string, private on: (n: Notice) => void) {}
  start() { if (this.timer) return; fs.mkdirSync(this.dir, { recursive: true }); this.sweep(false); this.timer = setInterval(() => this.sweep(true), 900); }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }
  private sweep(tell: boolean) {
    let names: string[]; try { names = fs.readdirSync(this.dir); } catch { return; }
    for (const n of names) {
      if (!/^[\w-]{1,64}\.json$/.test(n)) continue; const f = path.join(this.dir, n); let raw = '';
      try { const st = fs.lstatSync(f); if (st.isFile() && st.size < 5_000_000) raw = fs.readFileSync(f, 'utf8'); fs.rmSync(f); } catch { continue; }
      const e = tell && raw ? parseNotice(raw) : null; if (!e) continue;
      // O mesmo pedido chega duas vezes: na hora e de novo após alguns segundos de espera.
      const key = `${e.session}:${e.kind === 'done' ? 'fim' : 'espera'}`, now = Date.now(); if (now - (this.last.get(key) ?? 0) < (e.kind === 'done' ? 3000 : 12_000)) continue; this.last.set(key, now); this.on(e);
    }
  }
}

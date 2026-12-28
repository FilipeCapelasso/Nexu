import fs from 'node:fs';
import path from 'node:path';

/** Leitor de tar em fluxo que grava só os arquivos pedidos, sempre pelo nome-base: nenhum caminho do pacote é usado. */
export class TarPicker {
  private head = Buffer.alloc(0); private left = 0; private pad = 0; private fd: number | null = null; private found = new Set<string>();
  constructor(private dir: string, private wanted: string[]) {}
  push(chunk: Buffer) {
    let b = chunk;
    while (b.length) {
      if (this.left > 0) {
        const part = b.subarray(0, this.left);
        if (this.fd !== null) fs.writeSync(this.fd, part);
        this.left -= part.length; b = b.subarray(part.length);
        if (this.left === 0 && this.fd !== null) { fs.closeSync(this.fd); this.fd = null; }
        continue;
      }
      if (this.pad > 0) { const n = Math.min(this.pad, b.length); this.pad -= n; b = b.subarray(n); continue; }
      const need = 512 - this.head.length;
      this.head = Buffer.concat([this.head, b.subarray(0, need)]); b = b.subarray(need);
      if (this.head.length < 512) return;
      const h = this.head; this.head = Buffer.alloc(0);
      if (h.every((x) => x === 0)) continue;
      const size = parseInt(h.toString('latin1', 124, 136).replace(/\0.*$/, '').trim() || '0', 8);
      if (!Number.isFinite(size)) throw new Error('Pacote de voz inválido.');
      const type = String.fromCharCode(h[156]!), base = path.posix.basename(h.toString('utf8', 0, 100).replace(/\0.*$/s, ''));
      this.left = size; this.pad = (512 - (size % 512)) % 512;
      if ((type === '0' || type === '\0') && this.wanted.includes(base) && !this.found.has(base)) { this.found.add(base); this.fd = fs.openSync(path.join(this.dir, base), 'wx'); }
    }
  }
  finish() {
    if (this.fd !== null || this.left > 0) { if (this.fd !== null) fs.closeSync(this.fd); throw new Error('Pacote de voz incompleto.'); }
    const missing = this.wanted.filter((w) => !this.found.has(w));
    if (missing.length) throw new Error(`Pacote de voz sem: ${missing.join(', ')}`);
  }
}

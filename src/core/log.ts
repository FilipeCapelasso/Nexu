import fs from 'node:fs';
import path from 'node:path';
import { redact } from './redact';

const MAX = 1_000_000;
export class Logger {
  constructor(private file: string) { fs.mkdirSync(path.dirname(file), { recursive: true }); }
  private write(level: string, msg: string) {
    const line = `${new Date().toISOString()} ${level} ${redact(msg).replace(/[\r\n]+/g, ' ⏎ ')}\n`;
    try {
      if (fs.existsSync(this.file) && fs.statSync(this.file).size > MAX) fs.renameSync(this.file, this.file + '.1');
      fs.appendFileSync(this.file, line);
    } catch { /* falta de log não derruba o app */ }
  }
  info(m: string) { this.write('INFO', m); }
  warn(m: string) { this.write('AVISO', m); }
  error(m: string, e?: unknown) { this.write('ERRO', e === undefined ? m : `${m}: ${e instanceof Error ? e.message : String(e)}`); }
}

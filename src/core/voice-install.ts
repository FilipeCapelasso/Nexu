import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Readable, Transform, Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import unbzip2 from 'unbzip2-stream';
import { TarPicker } from './tar';

export interface Model { url: string; sha256: string; bytes: number; files: string[] }
/** Baixa, confere o hash e só então extrai. Qualquer falha remove os arquivos parciais. */
export async function installVoice(dir: string, model: Model, get: (url: string) => Promise<Response>, progress: (v: number) => void) {
  const tmp = dir + '.parcial', archive = path.join(tmp, 'modelo.tar.bz2');
  fs.rmSync(tmp, { recursive: true, force: true }); fs.mkdirSync(tmp, { recursive: true });
  try {
    const res = await get(model.url);
    if (!res.ok || !res.body) throw new Error(`O download falhou (HTTP ${res.status}).`);
    const hash = createHash('sha256'); let got = 0, last = 0;
    await pipeline(Readable.fromWeb(res.body as any), new Transform({ transform(c: Buffer, _e, cb) {
      got += c.length; hash.update(c);
      if (got > model.bytes) { cb(new Error('O arquivo baixado é maior que o esperado.')); return; }
      const p = got / model.bytes; if (p - last > 0.01) { last = p; progress(p * 0.7); }
      cb(null, c);
    } }), fs.createWriteStream(archive));
    if (hash.digest('hex') !== model.sha256) throw new Error('O arquivo baixado não confere com o hash esperado e foi descartado.');
    let read = 0, lastP = 0;
    const picker = new TarPicker(tmp, model.files);
    await pipeline(fs.createReadStream(archive), new Transform({ transform(c: Buffer, _e, cb) { read += c.length; const p = read / model.bytes; if (p - lastP > 0.01) { lastP = p; progress(0.7 + p * 0.3); } cb(null, c); } }),
      unbzip2() as unknown as Transform, new Writable({ write(c, _e, cb) { try { picker.push(c); cb(); } catch (e) { cb(e as Error); } } }));
    picker.finish();
    fs.rmSync(archive); fs.rmSync(dir, { recursive: true, force: true }); fs.renameSync(tmp, dir);
  } catch (e) { fs.rmSync(tmp, { recursive: true, force: true }); throw e; }
}


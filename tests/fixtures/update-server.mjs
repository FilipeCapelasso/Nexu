// Servidor local que oferece uma versão nova no teste de atualização. Uso: node update-server.mjs <pasta> <porta>
import { createServer } from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const [dir, port] = process.argv.slice(2);
createServer((q, r) => {
  const f = path.join(dir, path.basename(decodeURIComponent(q.url.split('?')[0]))); console.log(q.method, q.url, q.headers.range ?? '');
  if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  const size = fs.statSync(f).size, m = /^bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? ''); const a = m ? +m[1] : 0, b = m && m[2] ? +m[2] : size - 1;
  r.writeHead(m ? 206 : 200, { 'content-length': b - a + 1, 'accept-ranges': 'bytes', ...(m ? { 'content-range': `bytes ${a}-${b}/${size}` } : {}) }); fs.createReadStream(f, { start: a, end: b }).pipe(r);
}).listen(+port, '127.0.0.1');

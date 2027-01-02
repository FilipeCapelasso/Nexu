/** Procura e lista arquivos dentro das pastas liberadas. Só nomes, tamanhos e datas: o conteúdo não é lido. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { blockedFolderReason, realInside } from './paths';
import { fold } from './text';

const SKIP = /^(\..*|node_modules|\$recycle\.bin|system volume information|appdata)$/i;
const size = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : n < 1073741824 ? `${(n / 1048576).toFixed(1)} MB` : `${(n / 1073741824).toFixed(1)} GB`).replace('.', ',');
const info = async (p: string) => { const s = await fs.stat(p).catch(() => null); return s ? ` (${size(s.size)}, ${s.mtime.toLocaleDateString('pt-BR')})` : ''; };
async function allowed(folders: string[], p: string, full: boolean) {
  const real = await realInside(folders, p); if (!real || (!full && blockedFolderReason(real))) throw new Error('Essa pasta não está liberada no Nexus.');
  if (!(await fs.stat(real)).isDirectory()) throw new Error('O caminho não é uma pasta.'); return real;
}
export async function listFolder(folders: string[], folder?: string, full = false): Promise<string> {
  if (!folder) return folders.length ? `Pastas liberadas:\n${folders.join('\n')}` : 'Nenhuma pasta liberada.';
  const real = await allowed(folders, folder, full), all = (await fs.readdir(real, { withFileTypes: true })).filter((e) => full || !SKIP.test(e.name)).sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name, 'pt-BR'));
  if (!all.length) return `${real} está vazia.`;
  const lines = await Promise.all(all.slice(0, 200).map(async (e) => (e.isDirectory() ? `[pasta] ${e.name}` : `${e.name}${await info(path.join(real, e.name))}`)));
  return `${real}\n${lines.join('\n')}${all.length > 200 ? `\n… e mais ${all.length - 200}` : ''}`;
}
/** Costumam guardar senhas ou chaves. */
const KEYS = /^(\.env.*|id_(rsa|dsa|ecdsa|ed25519).*|.*\.(pem|key|pfx|p12|kdbx|ppk))$/i;
/** Conteúdo de um arquivo de texto das pastas liberadas. */
export async function readText(folders: string[], file: string, full = false, max = 200_000): Promise<string> {
  const real = await realInside(folders, file); if (!real || (!full && blockedFolderReason(path.dirname(real)))) throw new Error('Esse arquivo não está em uma pasta liberada no Nexus.');
  if (KEYS.test(path.basename(real))) throw new Error('Esse arquivo costuma guardar senhas ou chaves. Não leio.'); const st = await fs.stat(real); if (!st.isFile()) throw new Error('O caminho não é um arquivo.');
  const h = await fs.open(real); try { const b = Buffer.alloc(Math.min(st.size, max)); await h.read(b, 0, b.length, 0); if (b.includes(0)) throw new Error('Esse arquivo não é de texto simples. Abra com arquivo_abrir e olhe a tela.'); return b.toString('utf8') + (st.size > max ? '\n… o arquivo continua' : ''); } finally { await h.close(); }
}
export async function findFiles(folders: string[], name: string, folder?: string, full = false, limitMs = 8000): Promise<string> {
  const roots = folder ? [await allowed(folders, folder, full)] : folders; if (!roots.length) return 'Nenhuma pasta liberada.';
  const words = fold(name).split(/\s+/).filter(Boolean), hits: string[] = [], end = Date.now() + limitMs, seen = new Set<string>(); let count = 0, cut = false; const queue = [...roots];
  while (queue.length && hits.length < 40) {
    if (Date.now() > end || count > 200_000) { cut = true; break; }
    const dir = queue.shift()!; if (seen.has(dir)) continue; seen.add(dir);
    // Atalhos para outras pastas não são seguidos: poderiam sair da área liberada.
    for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) { count++; if (SKIP.test(e.name) || e.isSymbolicLink()) continue; const p = path.join(dir, e.name), n = fold(e.name); if (words.every((w) => n.includes(w))) hits.push(e.isDirectory() ? `[pasta] ${p}` : p); if (e.isDirectory()) queue.push(p); }
  }
  if (!hits.length) return `Nada com “${name}” no nome${cut ? ' no que deu para olhar a tempo. Diga uma pasta para eu procurar melhor.' : '.'}`;
  return (await Promise.all(hits.slice(0, 40).map(async (h) => h + (h.startsWith('[pasta]') ? '' : await info(h))))).join('\n') + (cut || hits.length >= 40 ? '\nPode haver mais. Diga uma pasta para eu procurar melhor.' : '');
}

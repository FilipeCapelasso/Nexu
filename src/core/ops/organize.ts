import fs from 'node:fs/promises';
import path from 'node:path';
import type { Move } from '../store';

const CATEGORIES: Record<string, string[]> = {
  Imagens: ['jpg','jpeg','png','gif','webp','bmp','svg','heic','tif','tiff','avif','ico','psd','raw'],
  Documentos: ['pdf','doc','docx','odt','rtf','txt','md','epub'],
  Planilhas: ['xls','xlsx','ods','csv','tsv'],
  Apresentações: ['ppt','pptx','odp','key'],
  Vídeos: ['mp4','mov','avi','mkv','webm','wmv','m4v'],
  Áudio: ['mp3','wav','flac','ogg','m4a','aac','wma','opus'],
  Compactados: ['zip','rar','7z','tar','gz','bz2','xz'],
  Instaladores: ['exe','msi','msix','appx','iso','dmg','deb'],
  Código: ['js','ts','tsx','jsx','py','java','c','cpp','h','cs','go','rs','php','rb','html','css','json','xml','yml','yaml','sql','ps1','sh'],
};
const BY_EXT = new Map(Object.entries(CATEGORIES).flatMap(([c, exts]) => exts.map((e) => [e, c] as const)));
/** Downloads em andamento, arquivos do Windows e temporários do Office ficam onde estão. */
const SKIP = /^(desktop\.ini|thumbs\.db|~\$.*|\..*)$|\.(crdownload|part|partial|tmp|download)$/i;
const MAX_FILES = 5000;

export async function planOrganize(folder: string, mode: 'type' | 'month', signal?: AbortSignal): Promise<Move[]> {
  const entries = await fs.readdir(folder, { withFileTypes: true });
  const taken = new Map<string, Set<string>>();
  const namesIn = async (dir: string) => {
    let s = taken.get(dir);
    if (!s) { s = new Set((await fs.readdir(dir).catch(() => [] as string[])).map((n) => n.toLowerCase())); taken.set(dir, s); }
    return s;
  };
  const moves: Move[] = [];
  const files = entries.filter((e) => e.isFile() && !SKIP.test(e.name)).sort((a, b) => a.name.localeCompare(b.name));
  if (files.length > MAX_FILES) throw new Error(`A pasta tem ${files.length} arquivos. O limite por vez é ${MAX_FILES}.`);
  for (const e of files) {
    signal?.throwIfAborted();
    const from = path.join(folder, e.name);
    const ext = path.extname(e.name).slice(1).toLowerCase();
    let sub: string;
    if (mode === 'type') sub = BY_EXT.get(ext) ?? 'Outros';
    else { const d = (await fs.stat(from)).mtime; sub = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
    const dir = path.join(folder, sub);
    const names = await namesIn(dir);
    const base = path.basename(e.name, path.extname(e.name));
    let name = e.name;
    for (let i = 2; names.has(name.toLowerCase()); i++) name = `${base} (${i})${path.extname(e.name)}`;
    names.add(name.toLowerCase());
    moves.push({ from, to: path.join(dir, name) });
  }
  return moves;
}

async function moveNoOverwrite(from: string, to: string) {
  await fs.mkdir(path.dirname(to), { recursive: true });
  // A pasta de destino não pode ser um atalho para fora: compara o caminho real com o da origem.
  const st = await fs.lstat(from);
  if (!st.isFile()) throw new Error(`"${path.basename(from)}" deixou de ser um arquivo comum.`);
  // link+unlink falha se o destino existir; rename sobrescreveria em silêncio.
  try { await fs.link(from, to); }
  catch (e) {
    const code = (e as NodeJS.ErrnoException).code;
    if (code === 'EEXIST') throw new Error(`Já existe "${path.basename(to)}" no destino. Nada foi sobrescrito.`);
    if (code === 'ENOENT') throw new Error(`"${path.basename(from)}" não está mais na pasta.`);
    // FAT/exFAT não têm hardlink: copia com falha se existir, depois remove a origem.
    await fs.copyFile(from, to, fs.constants.COPYFILE_EXCL);
    await fs.utimes(to, st.atime, st.mtime);
  }
  try { await fs.unlink(from); }
  catch (e) { await fs.unlink(to).catch(() => {}); throw new Error(`"${path.basename(from)}" está em uso (${(e as NodeJS.ErrnoException).code}).`); }
}

export interface MoveOutcome { done: Move[]; failed: { move: Move; error: string }[]; cancelled: boolean }
export async function executeMoves(folder: string, moves: Move[], opts: { signal: AbortSignal; onProgress: (f: number) => void; onMoved?: (done: Move[]) => void }): Promise<MoveOutcome> {
  const root = await fs.realpath(folder);
  const out: MoveOutcome = { done: [], failed: [], cancelled: false };
  for (const [i, move] of moves.entries()) {
    if (opts.signal.aborted) { out.cancelled = true; break; }
    try {
      for (const p of [move.from, move.to]) {
        const dir = await fs.realpath(path.dirname(p)).catch(() => null);
        if (dir && dir !== root && path.dirname(dir) !== root) throw new Error('O destino aponta para fora da pasta liberada.');
      }
      await moveNoOverwrite(move.from, move.to);
      out.done.push(move);
      if (out.done.length % 25 === 0) opts.onMoved?.(out.done);
    } catch (e) { out.failed.push({ move, error: e instanceof Error ? e.message : String(e) }); }
    opts.onProgress((i + 1) / moves.length);
  }
  opts.onMoved?.(out.done);
  return out;
}
export const reverseMoves = (moves: Move[]): Move[] => moves.toReversed().map((m) => ({ from: m.to, to: m.from }));
/** Remove só as subpastas que ficaram vazias. rmdir falha em pasta com conteúdo. */
export async function removeEmptyDirs(dirs: Iterable<string>) { for (const d of new Set(dirs)) await fs.rmdir(d).catch(() => {}); }

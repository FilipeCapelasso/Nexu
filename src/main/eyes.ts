/** Fotos da tela. A que vai para o Claude é reduzida e não é gravada; a que a pessoa manda salvar sai em PNG, pixel por pixel. */
import { desktopCapturer, screen, type Display, type NativeImage } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fold } from '../core/text';

export interface Look { data: string; mimeType: string; width: number; height: number; /** Converte um ponto da imagem para o ponto físico da tela. */ point: (x: number, y: number) => { x: number; y: number } }
/** O principal é sempre o 1. */
export function displays(): Display[] { const p = screen.getPrimaryDisplay(); return [p, ...screen.getAllDisplays().filter((d) => d.id !== p.id).sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y)]; }
export function display(n: number): Display { const all = displays(), d = all[n - 1]; if (!d) throw new Error(all.length === 1 ? 'Este computador só tem um monitor.' : `Este computador tem ${all.length} monitores.`); return d; }
export const physical = (d: Display) => ({ width: Math.round(d.size.width * d.scaleFactor), height: Math.round(d.size.height * d.scaleFactor) });
export async function grab(d: Display, size = physical(d)): Promise<NativeImage> {
  const list = await desktopCapturer.getSources({ types: ['screen'], thumbnailSize: size }), s = list.find((x) => x.display_id === String(d.id)) ?? (displays().length === 1 ? list[0] : undefined);
  if (!s || s.thumbnail.isEmpty()) throw new Error('Não consegui ver a tela. Ela pode estar bloqueada ou desligada.'); return s.thumbnail;
}
/** Para o Claude ver: no tamanho em que ele enxerga melhor, sem perder tempo enviando mais. */
export async function capture(n = 1): Promise<Look> {
  const d = display(n), k = Math.min(1, 1568 / Math.max(d.size.width, d.size.height)), img = await grab(d, { width: Math.round(d.size.width * k), height: Math.round(d.size.height * k) }), { width, height } = img.getSize();
  return { data: img.toJPEG(80).toString('base64'), mimeType: 'image/jpeg', width, height, point: (x, y) => { const p = { x: Math.round(d.bounds.x + (Math.min(x, width - 1) / width) * d.bounds.width), y: Math.round(d.bounds.y + (Math.min(y, height - 1) / height) * d.bounds.height) }; return process.platform === 'win32' ? screen.dipToScreenPoint(p) : p; } };
}
const two = (n: number) => String(n).padStart(2, '0');
export const stamp = (t = new Date()) => `${t.getFullYear()}-${two(t.getMonth() + 1)}-${two(t.getDate())} ${two(t.getHours())}-${two(t.getMinutes())}-${two(t.getSeconds())}`;
/** Um nome que ainda não existe. */
export function fresh(dir: string, name: string, ext: string) { fs.mkdirSync(dir, { recursive: true }); for (let i = 1; ; i++) { const f = path.join(dir, `${name}${i > 1 ? ` (${i})` : ''}.${ext}`); if (!fs.existsSync(f)) return f; } }
export async function save(dir: string, monitor: number, window?: string): Promise<string[]> {
  const name = `Captura ${stamp()}`, put = async (img: NativeImage, n: string) => { const f = fresh(dir, n, 'png'); await fs.promises.writeFile(f, img.toPNG()); const { width, height } = img.getSize(); return `${f} (${width} por ${height})`; };
  if (window) {
    const big = displays().map(physical).reduce((a, b) => ({ width: Math.max(a.width, b.width), height: Math.max(a.height, b.height) })), list = await desktopCapturer.getSources({ types: ['window'], thumbnailSize: big });
    const w = list.find((x) => fold(x.name).includes(fold(window))); if (!w) throw new Error(`Nenhuma janela aberta tem “${window}” no título.`); if (w.thumbnail.isEmpty()) throw new Error('Essa janela está minimizada. Restaure-a antes.'); return [await put(w.thumbnail, name)];
  }
  const all = monitor ? [display(monitor)] : displays(), out: string[] = []; for (const [i, d] of all.entries()) out.push(await put(await grab(d), all.length > 1 ? `${name} monitor ${i + 1}` : name)); return out;
}

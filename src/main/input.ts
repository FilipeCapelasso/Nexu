/** Mouse e teclado usados pelo Nexus a pedido. Cada ação leva uma marca que a guarda reconhece. */
import type { MEDIA_KEYS } from '../shared/contract';

type MediaKey = (typeof MEDIA_KEYS)[number];

const OURS = 0x4e585553, SIZE = 40;
let send: ((n: number, b: Uint8Array, size: number) => number) | null = null, move: ((x: number, y: number) => boolean) | null = null, where: ((p: number[]) => boolean) | null = null;
function load() { if (process.platform !== 'win32') throw new Error('Usar o mouse e o teclado funciona somente no Windows.'); if (send) return; const user = (require('koffi') as typeof import('koffi')).load('user32.dll'); send = user.func('uint32_t __stdcall SendInput(uint32_t n, const uint8_t *inputs, int size)'); move = user.func('bool __stdcall SetCursorPos(int x, int y)'); where = user.func('bool __stdcall GetCursorPos(_Out_ int32_t *pt)'); }
/** Estruturas INPUT de 64 bits montadas à mão: tipo em 0, união em 8. */
export function mouseInput(flags: number, data = 0): Buffer { const b = Buffer.alloc(SIZE); b.writeUInt32LE(0, 0); b.writeInt32LE(data, 16); b.writeUInt32LE(flags, 20); b.writeUInt32LE(OURS, 32); return b; }
export function keyInput(vk: number, scan: number, flags: number): Buffer { const b = Buffer.alloc(SIZE); b.writeUInt32LE(1, 0); b.writeUInt16LE(vk, 8); b.writeUInt16LE(scan, 10); b.writeUInt32LE(flags, 12); b.writeUInt32LE(OURS, 24); return b; }
function push(list: Buffer[]) { load(); if (send!(list.length, Buffer.concat(list), SIZE) !== list.length) throw new Error('O Windows recusou a ação. A janela da frente pode ser de um programa aberto como administrador.'); }
const VK: Record<string, number> = { enter: 13, tab: 9, esc: 27, backspace: 8, delete: 46, espaco: 32, cima: 38, baixo: 40, esquerda: 37, direita: 39, pagina_acima: 33, pagina_abaixo: 34, inicio: 36, fim: 35, f2: 113, f4: 115, f5: 116, f11: 122, ctrl: 17, shift: 16, alt: 18 };
Object.assign(VK, { win: 91, windows: 91, insert: 45, printscreen: 44, pausa: 19, capslock: 20, numlock: 144, scrolllock: 145, menu: 93, 'vírgula': 188, virgula: 188, ponto: 190, menos: 189, mais: 187, mudo: 173, altgr: 165, home: 36, end: 35, pageup: 33, pgup: 33, pagedown: 34, pgdn: 34, pgdown: 34, page_up: 33, page_down: 34, up: 38, down: 40, left: 37, right: 39, space: 32, 'espaço': 32, escape: 27, return: 13, del: 46, ins: 45, control: 17, cmd: 91, super: 91, meta: 91, option: 18, pause: 19, prtsc: 44, apps: 93, 'página_acima': 33, 'página_abaixo': 34, 'início': 36, comma: 188, period: 190, minus: 189, plus: 187, tecla_win: 91 }, Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`f${i + 1}`, 112 + i])));
const EXT = new Set([33, 34, 35, 36, 37, 38, 39, 40, 44, 45, 46, 91, 93, 144, 165, 173]);
/** Lê uma combinação como “win+r” ou “ctrl+shift+esc”. */
export function keyCodes(k: string): number[] { const v = k.toLowerCase().split('+').map((p) => p.trim().replace(/[\s-]+/g, '_')).map((p) => (Object.hasOwn(VK, p) ? VK[p]! : /^[a-z0-9]$/.test(p) ? p.toUpperCase().charCodeAt(0) : -1)); if (!v.length || v.length > 5 || v.includes(-1)) throw new Error(`Não conheço a tecla “${k}”. Use nomes como enter, f5, win+r, alt+tab, ctrl+shift+esc.`); return v; }
export function keyList(k: string): Buffer[] { const v = keyCodes(k), e = (x: number) => (EXT.has(x) ? 1 : 0); return [...v.map((x) => keyInput(x, 0, e(x))), ...[...v].reverse().map((x) => keyInput(x, 0, 2 | e(x)))]; }
export const press = (k: string) => push(keyList(k));
/** Mantém a combinação apertada por um tempo. Solta mesmo se algo falhar no meio. */
export async function hold(k: string, ms: number) { const l = keyList(k), half = l.length / 2; push(l.slice(0, half)); try { await new Promise((r) => setTimeout(r, ms)); } finally { push(l.slice(half)); } }
export function textList(t: string): Buffer[] { const out: Buffer[] = []; for (const c of t.replace(/\r\n?/g, '\n')) { if (c === '\n') { out.push(keyInput(13, 0, 0), keyInput(13, 0, 2)); continue; } for (let i = 0; i < c.length; i++) out.push(keyInput(0, c.charCodeAt(i), 4), keyInput(0, c.charCodeAt(i), 6)); } return out; }
/** Em blocos, para o programa que recebe acompanhar. */
export async function type(t: string) { const l = textList(t); for (let i = 0; i < l.length; i += 40) { push(l.slice(i, i + 40)); await new Promise((r) => setTimeout(r, 12)); } }
export function moveTo(x: number, y: number) { load(); if (!move!(Math.round(x), Math.round(y))) throw new Error('O Windows não deixou mover o mouse.'); }
export function cursor(): { x: number; y: number } { load(); const p = [0, 0]; where!(p); return { x: p[0]!, y: p[1]! }; }
/** Desliza até o ponto, acelerando e freando. */
export async function glide(x: number, y: number, ms: number) { const a = cursor(), n = Math.max(1, Math.round(ms / 10)); for (let i = 1; i <= n; i++) { const u = i / n, e = u < 0.5 ? 2 * u * u : 1 - (2 - 2 * u) ** 2 / 2; moveTo(a.x + (x - a.x) * e, a.y + (y - a.y) * e); await new Promise((r) => setTimeout(r, 10)); } }
export function button(down: boolean) { push([mouseInput(down ? 2 : 4)]); }
export function click(button: 'left' | 'right' | 'middle', times: number) { const [d, u] = button === 'left' ? [2, 4] : button === 'right' ? [8, 16] : [32, 64]; for (let i = 0; i < times; i++) push([mouseInput(d), mouseInput(u)]); }
/** Aperta, leva até o destino aos poucos e solta: muitos programas ignoram um salto. */
export async function drag(x1: number, y1: number, x2: number, y2: number) { moveTo(x1, y1); push([mouseInput(2)]); try { for (let i = 1; i <= 12; i++) { await new Promise((r) => setTimeout(r, 15)); moveTo(x1 + ((x2 - x1) * i) / 12, y1 + ((y2 - y1) * i) / 12); } } finally { push([mouseInput(4)]); } }
const MEDIA: Record<MediaKey, number> = { mute: 173, down: 174, up: 175, next: 176, previous: 177, play: 179 };
export function media(k: MediaKey, times: number) { for (let i = 0; i < times; i++) push([keyInput(MEDIA[k], 0, 1), keyInput(MEDIA[k], 0, 3)]); }
export const scroll = (n: number) => push([mouseInput(0x800, -120 * n)]);

/** Mouse e teclado usados pelo Nexus a pedido. Cada ação leva uma marca que a guarda reconhece. */
import type { Key } from '../core/tools';
import type { MEDIA_KEYS } from '../shared/contract';

type MediaKey = (typeof MEDIA_KEYS)[number];

const OURS = 0x4e585553, SIZE = 40;
let send: ((n: number, b: Uint8Array, size: number) => number) | null = null, move: ((x: number, y: number) => boolean) | null = null;
function load() { if (process.platform !== 'win32') throw new Error('Usar o mouse e o teclado funciona somente no Windows.'); if (send) return; const user = (require('koffi') as typeof import('koffi')).load('user32.dll'); send = user.func('uint32_t __stdcall SendInput(uint32_t n, const uint8_t *inputs, int size)'); move = user.func('bool __stdcall SetCursorPos(int x, int y)'); }
/** Estruturas INPUT de 64 bits montadas à mão: tipo em 0, união em 8. */
export function mouseInput(flags: number, data = 0): Buffer { const b = Buffer.alloc(SIZE); b.writeUInt32LE(0, 0); b.writeInt32LE(data, 16); b.writeUInt32LE(flags, 20); b.writeUInt32LE(OURS, 32); return b; }
export function keyInput(vk: number, scan: number, flags: number): Buffer { const b = Buffer.alloc(SIZE); b.writeUInt32LE(1, 0); b.writeUInt16LE(vk, 8); b.writeUInt16LE(scan, 10); b.writeUInt32LE(flags, 12); b.writeUInt32LE(OURS, 24); return b; }
function push(list: Buffer[]) { load(); if (send!(list.length, Buffer.concat(list), SIZE) !== list.length) throw new Error('O Windows recusou a ação. A janela da frente pode ser de um programa aberto como administrador.'); }
const VK: Record<string, number> = { enter: 13, tab: 9, esc: 27, backspace: 8, delete: 46, espaco: 32, cima: 38, baixo: 40, esquerda: 37, direita: 39, pagina_acima: 33, pagina_abaixo: 34, inicio: 36, fim: 35, f2: 113, f4: 115, f5: 116, f11: 122, ctrl: 17, shift: 16, alt: 18 };
const EXT = new Set([33, 34, 35, 36, 37, 38, 39, 40, 46]);
export function keyList(k: Key): Buffer[] { const v = k.split('+').map((p) => VK[p] ?? p.toUpperCase().charCodeAt(0)), e = (x: number) => (EXT.has(x) ? 1 : 0); return [...v.map((x) => keyInput(x, 0, e(x))), ...[...v].reverse().map((x) => keyInput(x, 0, 2 | e(x)))]; }
export const press = (k: Key) => push(keyList(k));
export function textList(t: string): Buffer[] { const out: Buffer[] = []; for (const c of t.replace(/\r\n?/g, '\n')) { if (c === '\n') { out.push(keyInput(13, 0, 0), keyInput(13, 0, 2)); continue; } for (let i = 0; i < c.length; i++) out.push(keyInput(0, c.charCodeAt(i), 4), keyInput(0, c.charCodeAt(i), 6)); } return out; }
/** Em blocos, para o programa que recebe acompanhar. */
export async function type(t: string) { const l = textList(t); for (let i = 0; i < l.length; i += 40) { push(l.slice(i, i + 40)); await new Promise((r) => setTimeout(r, 12)); } }
export function moveTo(x: number, y: number) { load(); if (!move!(Math.round(x), Math.round(y))) throw new Error('O Windows não deixou mover o mouse.'); }
export function click(button: 'left' | 'right', times: number) { const [d, u] = button === 'left' ? [2, 4] : [8, 16]; for (let i = 0; i < times; i++) push([mouseInput(d), mouseInput(u)]); }
/** Aperta, leva até o destino aos poucos e solta: muitos programas ignoram um salto. */
export async function drag(x1: number, y1: number, x2: number, y2: number) { moveTo(x1, y1); push([mouseInput(2)]); try { for (let i = 1; i <= 12; i++) { await new Promise((r) => setTimeout(r, 15)); moveTo(x1 + ((x2 - x1) * i) / 12, y1 + ((y2 - y1) * i) / 12); } } finally { push([mouseInput(4)]); } }
const MEDIA: Record<MediaKey, number> = { mute: 173, down: 174, up: 175, next: 176, previous: 177, play: 179 };
export function media(k: MediaKey, times: number) { for (let i = 0; i < times; i++) push([keyInput(MEDIA[k], 0, 1), keyInput(MEDIA[k], 0, 3)]); }
export const scroll = (n: number) => push([mouseInput(0x800, -120 * n)]);

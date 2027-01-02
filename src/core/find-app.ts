/** Acha um programa pelo nome, com alguma tolerância a erro de digitação. */
import type { AppEntry } from '../shared/contract';
import { distance, fold } from './text';

export function findApp(name: string, apps: AppEntry[]): AppEntry | null {
  const n = fold(name).replace(/[^a-z0-9 ]/g, '').trim(); if (n.length < 2) return null; let best: AppEntry | null = null, top = 0;
  for (const a of apps) { const f = fold(a.name).replace(/[^a-z0-9 ]/g, '').trim(); const s = f === n ? 100 : f.split(' ').includes(n) || ` ${f} `.includes(` ${n} `) ? 80 - f.length / 10 : f.startsWith(n) && n.length > 3 ? 70 - f.length / 10 : n.length > 4 && distance(f, n) <= (n.length > 8 ? 2 : 1) ? 60 : 0; if (s > top) { top = s; best = a; } }
  return best;
}

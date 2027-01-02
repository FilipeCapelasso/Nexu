import type { Activity, AvatarState } from '../../shared/contract';
/** Expressão do rosto. Cada número move uma placa ou a luz dos olhos e da boca. */
export interface Look {
  /** Cor dos olhos e cor da energia que vaza entre as placas. */ eye: string; line: string;
  /** Pálpebra (0 fechada), olho que sorri, inclinação (positivo é bravo) e tamanho. */ open: number; happy: number; slant: number; size: number;
  /** Sobrancelhas: altura, ângulo (positivo é bravo) e diferença entre as duas. */ brow: number; frown: number; cocked: number;
  smile: number; mouth: number; mouthW: number; teeth: number; skew: number;
  /** Íris, anéis de foco acesos e um olho mais fechado que o outro. */ iris: number; focus: number; lazy: number;
  tilt: number; pitch: number; /** Lâminas da coroa: -1 caídas, 1 em pé. */ crown: number; /** Força da energia e quanto as placas se abrem. */ power: number; spread: number; pulse: number; spin: number; shake: number; bob: number; sparks: number;
  gaze: 'cursor' | 'user' | 'up' | 'down' | 'none' | 'prop' | 'bored'; act: Activity;
}
const RED = '#ff1b16';
/** Neutro: sério, seguro, com meio sorriso. */
const neutral: Look = { eye: '#ffe9e2', line: RED, open: 0.84, happy: 0, slant: 0.04, size: 1, brow: 0, frown: 0.05, cocked: 0, smile: 0.7, mouth: 0, mouthW: 0.5, teeth: 0, skew: 0.5, iris: 1, focus: 0, lazy: 0, tilt: 0, pitch: 0, crown: 0.1, power: 0.75, spread: 0, pulse: 0.15, spin: 0.25, shake: 0, bob: 1, sparks: 0.1, gaze: 'cursor', act: 'none' };
const L = (p: Partial<Look>): Look => ({ ...neutral, ...p });
/** As cinco expressões que dão o tom de todas as outras. */
export const MOODS = {
  neutro: neutral,
  raiva: L({ eye: '#ffb38c', open: 0.66, slant: 0.85, size: 1.06, brow: -0.55, frown: 1, smile: -0.75, mouth: 0.8, mouthW: 0.85, teeth: 1, skew: 0, iris: 0.72, crown: 1, power: 1.7, spread: 1, pulse: 1, spin: 2.2, shake: 1, sparks: 1, pitch: -0.1 }),
  tedio: L({ eye: '#e6c3ba', open: 0.36, slant: -0.18, brow: -0.1, frown: -0.35, cocked: 0.55, smile: -0.3, mouthW: 0.42, skew: -1.5, iris: 0.95, lazy: 0.08, tilt: 0.17, pitch: -0.08, crown: -0.8, power: 0.3, pulse: 0, spin: 0.05, bob: 0.5, sparks: 0, gaze: 'bored' }),
  animado: L({ eye: '#fff6ea', open: 1, happy: 0.55, slant: 0.05, size: 1.16, brow: 0.9, frown: -0.2, smile: 1, mouth: 0.85, mouthW: 0.72, teeth: 0.5, skew: 0, iris: 1.14, crown: 1, power: 1.25, spread: 0.3, pulse: 0.8, spin: 1.2, sparks: 1, gaze: 'user' }),
  trabalhando: L({ eye: '#fff1ec', open: 0.58, slant: 0.34, brow: -0.25, frown: 0.5, cocked: 0.18, smile: 0.05, mouthW: 0.3, skew: 0.4, iris: 0.86, focus: 1, crown: 0.35, power: 1.05, pulse: 0.5, spin: 3, sparks: 0.45, gaze: 'prop' }),
} satisfies Record<string, Look>;
const M = (m: keyof typeof MOODS, p: Partial<Look> = {}): Look => ({ ...MOODS[m], ...p });
export const LOOKS: Record<AvatarState, Look> = {
  starting: L({ open: 0, power: 1.5, pulse: 1, spin: 2, sparks: 1, gaze: 'none', smile: 0.1, skew: 0 }),
  idle: neutral,
  listening: L({ open: 0.95, size: 1.06, brow: 0.5, frown: -0.1, cocked: 0.3, smile: 0.35, tilt: 0.14, crown: 0.9, pulse: 1, power: 1.05, gaze: 'user', iris: 1.1 }),
  thinking: L({ open: 0.68, brow: 0.25, frown: 0.25, cocked: 0.7, smile: 0, mouthW: 0.24, skew: 0.9, tilt: -0.12, pitch: 0.08, focus: 0.5, crown: 0.3, power: 0.95, pulse: 0.7, spin: 1.6, sparks: 0.7, gaze: 'up' }),
  working: M('trabalhando', { act: 'screen' }),
  approval: L({ eye: '#ffdca0', open: 1, size: 1.08, brow: 0.7, frown: -0.15, cocked: 0.5, smile: 0.15, mouth: 0.22, mouthW: 0.2, skew: 0, tilt: 0.08, crown: 0.8, power: 1.3, pulse: 1, gaze: 'user' }),
  done: M('animado'),
  error: M('raiva', { gaze: 'user' }),
  offline: M('tedio', { eye: '#b9b4b8', line: '#a5332e', cocked: 0, skew: 0, frown: -0.6, open: 0.45, power: 0.2, tilt: 0.06, gaze: 'down' }),
  paused: L({ eye: '#c9a8a2', open: 0, brow: -0.15, frown: -0.3, smile: 0.2, mouthW: 0.28, skew: 0, tilt: 0.16, pitch: -0.16, crown: -0.7, power: 0.22, pulse: 0, spin: 0, bob: 0.6, sparks: 0, gaze: 'none', act: 'sleep' }),
};
const only = (m: keyof typeof MOODS, p: Partial<Look> = {}): Partial<Look> => { const { act: _, ...rest } = MOODS[m]; return { ...rest, ...p }; };
/** O que ele faz por conta própria, ou enquanto executa um pedido. Muda só o que difere do estado. */
export const ACTS: Record<Exclude<Activity, 'none'>, Partial<Look>> = {
  fly: { smile: 0.8, skew: 0.4, slant: 0.3, open: 0.72, frown: 0.35, crown: -0.5, power: 1.3, spin: 3, sparks: 1, gaze: 'none' },
  screen: only('trabalhando'),
  tabs: only('trabalhando', { open: 0.8, brow: 0.1, frown: 0.2, smile: 0.5 }),
  search: only('trabalhando', { cocked: 0.5, brow: 0.05 }),
  files: only('trabalhando', { open: 0.72, smile: 0.35 }),
  sleep: { open: 0, brow: -0.15, frown: -0.3, cocked: 0, tilt: 0.16, pitch: -0.16, crown: -0.7, gaze: 'none', smile: 0.2, skew: 0, mouth: 0, mouthW: 0.25, power: 0.25, pulse: 0, spin: 0, sparks: 0, bob: 0.7 },
  bored: only('tedio'),
  wave: only('animado', { happy: 1, mouth: 0.6, cocked: 0.3 }),
  dance: only('animado', { happy: 0.9 }),
  guard: { open: 0.74, slant: 0.5, brow: -0.2, frown: 0.6, smile: -0.25, skew: 0, mouthW: 0.36, focus: 0.7, crown: 0.6, power: 1.2, pulse: 0.5, spin: 1.5, gaze: 'prop' },
  hold: only('raiva', { gaze: 'prop' }),
  // A pedido: a expressão pura, olhando para a pessoa.
  rage: only('raiva', { gaze: 'user' }), cheer: only('animado'), focus: only('trabalhando', { gaze: 'cursor' }), calm: only('neutro'),
};

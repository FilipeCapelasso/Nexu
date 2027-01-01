import type { Activity, AvatarState } from '../../shared/contract';
/** Rosto: uma máscara de pedra lascada. Cada número é um músculo ou uma falha no sinal. */
export interface Look {
  glow: string; /** pálpebra, de fechada a arregalada */ open: number; /** pálpebra de baixo espremida, de quem ri */ happy: number; /** sobrancelha: positivo é raiva, negativo é dor */ slant: number; /** tamanho da íris */ wide: number;
  smile: number; mouth: number; mouthW: number; /** sorriso puxado para um lado */ skew: number; tilt: number; pitch: number; gaze: 'cursor' | 'user' | 'up' | 'down' | 'none' | 'side' | 'sweep' | 'read'; bob: number; pulse: number; act: Activity;
  /** interferência constante */ noise: number; /** lascas que faltam na borda */ decay: number; /** cópias do rosto empilhadas */ echo: number; /** rosto fatiado, fora de ordem */ slab: number; /** feixe que varre o rosto */ beam: number; /** tremor de quem faz força */ shake: number;
}
const base: Look = { glow: '#ff3b22', open: 0.72, happy: 0, slant: 0.35, wide: 1, smile: 0.62, mouth: 0.2, mouthW: 0.62, skew: 0.25, tilt: 0.03, pitch: 0, gaze: 'cursor', bob: 1, pulse: 0.3, act: 'none', noise: 0.05, decay: 0, echo: 0, slab: 0, beam: 0, shake: 0 };
const L = (p: Partial<Look>): Look => ({ ...base, ...p });
export const LOOKS: Record<AvatarState, Look> = {
  starting: L({ open: 0, smile: 0.1, mouth: 0, noise: 0.8, decay: 0.5, pulse: 1, gaze: 'none' }),
  idle: base,
  listening: L({ glow: '#35ffc2', open: 1, slant: -0.1, wide: 1.5, smile: 0.35, mouth: 0.06, mouthW: 0.5, skew: 0, tilt: 0.26, gaze: 'user', pulse: 1, noise: 0.03 }),
  thinking: L({ glow: '#8d9bff', open: 0.78, slant: 0.6, wide: 0.7, smile: 0.1, mouth: 0.05, mouthW: 0.4, skew: 0.6, tilt: -0.14, pitch: 0.1, gaze: 'up', pulse: 0.6, noise: 0.2 }),
  working: L({ glow: '#4fb8ff', open: 0.6, slant: 0.6, smile: 0.45, mouth: 0.16, gaze: 'read', pulse: 0.5, noise: 0.14, act: 'screen' }),
  approval: L({ glow: '#ffae00', open: 1, slant: -0.2, wide: 1.35, smile: 0.95, mouth: 0.3, mouthW: 0.85, skew: 0, tilt: 0.16, gaze: 'user', pulse: 1, noise: 0.06 }),
  done: L({ glow: '#b4ff3a', open: 1, happy: 0.75, slant: 0.1, smile: 1.15, mouth: 0.62, mouthW: 1.05, skew: 0, gaze: 'user', pulse: 0.8, noise: 0.08 }),
  error: L({ glow: '#f4f1ea', open: 0.9, slant: -0.9, wide: 0.55, smile: -0.9, mouth: 0.75, mouthW: 0.45, skew: -0.5, tilt: -0.16, pitch: -0.12, gaze: 'down', bob: 0.5, noise: 0.5, decay: 0.12 }),
  offline: L({ glow: '#a3a7ab', open: 0.35, slant: -0.4, wide: 0.6, smile: -0.25, mouth: 0.05, mouthW: 0.5, pitch: -0.06, gaze: 'down', bob: 0.5, pulse: 0, noise: 0.45, decay: 0.28 }),
  paused: L({ glow: '#77706a', open: 0, slant: 0, smile: 0.25, mouth: 0, mouthW: 0.5, tilt: 0.14, pitch: -0.16, gaze: 'none', bob: 0.6, pulse: 0, noise: 0, decay: 0.06, act: 'sleep' }),
};
/** O que ele faz por conta própria, ou enquanto executa um pedido. Só o rosto conta a história. */
export const ACTS: Record<Exclude<Activity, 'none'>, Partial<Look>> = {
  fly: { smile: 0.95, mouth: 0.45, mouthW: 0.9, slant: 0.7, gaze: 'none', noise: 0.2 },
  screen: { glow: '#4fb8ff', gaze: 'read', smile: 0.45, pulse: 0.5, beam: 0.5 },
  tabs: { glow: '#4fb8ff', gaze: 'side', smile: 0.85, mouth: 0.3, open: 0.9, echo: 1 },
  search: { glow: '#4fb8ff', gaze: 'sweep', slant: 0.75, wide: 1.5, smile: 0.5, skew: 0.9, beam: 1, pulse: 0.6 },
  files: { glow: '#ffae00', gaze: 'side', smile: 0.7, mouth: 0.25, slab: 1 },
  sleep: { glow: '#77706a', open: 0, slant: 0, smile: 0.35, mouth: 0, mouthW: 0.6, tilt: 0.14, pitch: -0.16, gaze: 'none', pulse: 0, bob: 0.7, noise: 0 },
  wave: { open: 1, slant: -0.1, wide: 1.2, smile: 1.25, mouth: 0.4, mouthW: 1.1, skew: 0, tilt: 0.42, gaze: 'user' },
  guard: { glow: '#ffae00', open: 1, wide: 1.7, slant: 0.5, smile: 0.2, mouth: 0.08, skew: 0, tilt: 0, gaze: 'sweep', pulse: 0.7, noise: 0.04 },
  hold: { glow: '#ffae00', open: 1, wide: 0.6, slant: 1, smile: 0.5, mouth: 1, mouthW: 0.8, skew: 0, tilt: 0, gaze: 'down', pulse: 1, noise: 0.3, shake: 1 },
  dance: { open: 1, happy: 0.7, smile: 1.2, mouth: 0.6, mouthW: 1.05, skew: 0, gaze: 'user', noise: 0.15 },
};
/** Sustos: de tempos em tempos o rosto falha, e por um instante aparece outra coisa. */
export const SCARES = {
  /** O sorriso cresce devagar além do que devia, e volta de uma vez. */
  grin: { secs: 2.6, look: { smile: 1.5, mouth: 0.5, mouthW: 1.25, skew: 0, open: 1, wide: 0.6, slant: 0.1, gaze: 'user' }, slow: true },
  /** O pescoço quebra para o lado. */
  snap: { secs: 0.9, look: { tilt: -0.55, smile: 1.1, mouthW: 1, noise: 0.35 }, slow: false },
  tear: { secs: 0.45, look: { noise: 1.1 }, slow: false },
  /** A imagem escorre. */
  melt: { secs: 1.5, look: { smile: -0.7, mouth: 0.9, mouthW: 0.4, open: 1, wide: 0.45, slant: -0.8, noise: 0.25 }, slow: false },
  double: { secs: 0.9, look: { echo: 1, mouth: 0.7, noise: 0.3 }, slow: false },
  scream: { secs: 0.7, look: { mouth: 1.35, mouthW: 0.7, smile: -0.2, open: 1, wide: 0.5, slant: 0.9, shake: 1, noise: 0.6 }, slow: false },
  /** Apaga os olhos e fica só o sorriso. */
  dark: { secs: 1.4, look: { open: 0, smile: 1.3, mouth: 0.35, mouthW: 1.1, noise: 0.1 }, slow: false },
} as const satisfies Record<string, { secs: number; look: Partial<Look>; slow: boolean }>;
export type Scare = keyof typeof SCARES;

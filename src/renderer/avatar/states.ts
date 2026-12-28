import type { Activity, AvatarState } from '../../shared/contract';
/** Rosto: olhos e boca são desenhados por luz sobre a laca escura. Cada número é um músculo. */
export interface Look {
  glow: string; open: number; happy: number; slant: number; wide: number; smile: number; mouth: number; mouthW: number; blush: number;
  tilt: number; pitch: number; ears: number; gaze: 'cursor' | 'user' | 'up' | 'down' | 'none' | 'prop'; bob: number; pulse: number; motes: number; hands: Hands; act: Activity;
}
export type Hands = 'rest' | 'ear' | 'chin' | 'type' | 'raise' | 'cheer' | 'sad' | 'sleep' | 'wave' | 'fly' | 'swipe' | 'tap' | 'lens' | 'sort' | 'hold';
const base: Look = { glow: '#ffd27a', open: 0.92, happy: 0, slant: 0, wide: 1, smile: 0.5, mouth: 0, mouthW: 0.5, blush: 0.25, tilt: 0, pitch: 0, ears: 0, gaze: 'cursor', bob: 1, pulse: 0.2, motes: 0.1, hands: 'rest', act: 'none' };
const L = (p: Partial<Look>): Look => ({ ...base, ...p });
export const LOOKS: Record<AvatarState, Look> = {
  starting: L({ open: 0, hands: 'sleep', motes: 1, pulse: 1, gaze: 'none', smile: 0.2 }),
  idle: base,
  listening: L({ glow: '#58ecd2', open: 1, wide: 1.12, smile: 0.35, mouth: 0.12, mouthW: 0.3, tilt: 0.17, ears: 1, gaze: 'user', pulse: 1, hands: 'ear', motes: 0.3 }),
  thinking: L({ glow: '#8fb4ff', open: 0.74, slant: 0.1, smile: 0.1, mouthW: 0.3, tilt: -0.13, pitch: 0.1, ears: 0.3, gaze: 'up', pulse: 0.6, hands: 'chin', motes: 0.9 }),
  working: L({ glow: '#8fb4ff', open: 0.7, slant: 0.16, smile: 0.3, mouthW: 0.35, ears: 0.4, gaze: 'prop', pulse: 0.5, hands: 'type', motes: 0.5, act: 'screen' }),
  approval: L({ glow: '#ffb03b', open: 1, wide: 1.14, smile: 0.2, mouth: 0.25, mouthW: 0.25, tilt: 0.08, ears: 0.9, gaze: 'user', pulse: 1, hands: 'raise' }),
  done: L({ glow: '#8df0a8', open: 1, happy: 1, smile: 1, mouth: 0.5, mouthW: 0.6, blush: 0.8, ears: 0.8, gaze: 'user', hands: 'cheer', motes: 1 }),
  error: L({ glow: '#ff8a70', open: 0.72, slant: -0.42, smile: -0.8, mouthW: 0.4, blush: 0, tilt: -0.1, pitch: -0.14, ears: -0.9, gaze: 'down', bob: 0.5, hands: 'sad', motes: 0 }),
  offline: L({ glow: '#9fb3c9', open: 0.42, slant: -0.12, smile: -0.05, blush: 0, pitch: -0.06, ears: -0.6, gaze: 'down', bob: 0.5, pulse: 0, motes: 0 }),
  paused: L({ glow: '#8ea8c4', open: 0, smile: 0.2, mouthW: 0.3, tilt: 0.16, pitch: -0.2, ears: -0.7, gaze: 'none', bob: 0.6, pulse: 0, hands: 'sleep', motes: 0, act: 'sleep' }),
};
/** O que ele faz por conta própria, ou enquanto executa um pedido. Muda só o que difere do estado. */
export const ACTS: Record<Exclude<Activity, 'none'>, Partial<Look>> = {
  fly: { hands: 'fly', smile: 0.7, ears: -0.5, motes: 0.9, gaze: 'none' },
  screen: { glow: '#8fe3ff', hands: 'swipe', gaze: 'prop', smile: 0.45, pulse: 0.5 },
  tabs: { glow: '#8fe3ff', hands: 'tap', gaze: 'prop', smile: 0.8, open: 1, pulse: 0.6 },
  search: { glow: '#8fe3ff', hands: 'lens', gaze: 'prop', slant: 0.12, smile: 0.35, pulse: 0.6 },
  files: { glow: '#ffd27a', hands: 'sort', gaze: 'prop', smile: 0.6 },
  sleep: { open: 0, hands: 'sleep', tilt: 0.16, pitch: -0.2, ears: -0.7, gaze: 'none', smile: 0.25, mouthW: 0.25, pulse: 0, motes: 0, bob: 0.7 },
  wave: { hands: 'wave', happy: 1, smile: 1, mouth: 0.35, blush: 0.8, gaze: 'user', ears: 0.7 },
  guard: { glow: '#ffb03b', hands: 'lens', gaze: 'prop', open: 1, wide: 1.06, slant: 0.2, smile: 0.15, ears: 0.4, pulse: 0.7, motes: 0.1 },
  hold: { glow: '#ffb03b', hands: 'hold', gaze: 'prop', open: 1, wide: 1.1, slant: 0.42, smile: -0.35, mouth: 0.18, mouthW: 0.3, ears: -0.5, pulse: 1, motes: 0.6 },
  dance: { hands: 'cheer', happy: 1, smile: 1, mouth: 0.5, blush: 0.8, gaze: 'user', ears: 0.6, motes: 1 },
};

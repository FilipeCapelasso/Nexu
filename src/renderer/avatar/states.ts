import type { AvatarState } from '../../shared/contract';
export interface Look { glow: string; gap: number; spin: number; lid: number; brow: number; browTilt: number; mouth: Partial<Record<Mouth, number>>; tilt: number; gaze: 'cursor' | 'user' | 'up' | 'down' | 'none'; breathe: number; pulse: number; particles: number; saturation: number }
export type Mouth = 'aberta' | 'larga' | 'redonda' | 'sorriso' | 'triste' | 'fechada';
/** gap: distância entre as placas. É o gesto principal: fechada em repouso, aberta quando o pensamento circula. */
export const LOOKS: Record<AvatarState, Look> = {
  starting:  { glow: '#f2c46b', gap: 0.5,   spin: 1.6,  lid: 1,    brow: 0,     browTilt: 0,     mouth: {},                 tilt: 0,     gaze: 'none',   breathe: 0.4, pulse: 0.5, particles: 1,   saturation: 1 },
  idle:      { glow: '#f2c46b', gap: 0,     spin: 0.12, lid: 0.04, brow: 0.01,   browTilt: 0,     mouth: {},                 tilt: 0,     gaze: 'cursor', breathe: 1,   pulse: 0,   particles: 0.15,saturation: 1 },
  listening: { glow: '#3fd6c0', gap: 0.02,  spin: 0.3,  lid: 0,    brow: 0.035, browTilt: 0.05,  mouth: { redonda: 0.12 },  tilt: 0.13,  gaze: 'user',   breathe: 0.6, pulse: 1,   particles: 0.25,saturation: 1 },
  thinking:  { glow: '#5b8cff', gap: 0.1,   spin: 0.9,  lid: 0.25, brow: 0.01,  browTilt: -0.08, mouth: { fechada: 0.7 },   tilt: -0.07, gaze: 'up',     breathe: 0.6, pulse: 0.3, particles: 1,   saturation: 1 },
  working:   { glow: '#5b8cff', gap: 0.05,  spin: 2.2,  lid: 0.3,  brow: -0.015,browTilt: -0.14, mouth: { fechada: 0.4 },   tilt: 0,     gaze: 'down',   breathe: 0.5, pulse: 0.2, particles: 0.6, saturation: 1 },
  approval:  { glow: '#ff9d1c', gap: 0.03,  spin: 0,    lid: 0,    brow: 0.055, browTilt: 0.1,   mouth: { redonda: 0.25 },  tilt: 0.06,  gaze: 'user',   breathe: 0.7, pulse: 0.8, particles: 0,   saturation: 1 },
  done:      { glow: '#58cf86', gap: 0,     spin: 0.5,  lid: 0.3,  brow: 0.03,  browTilt: 0.04,  mouth: { sorriso: 1 },     tilt: 0.04,  gaze: 'user',   breathe: 1,   pulse: 0,   particles: 0.5, saturation: 1 },
  error:     { glow: '#ff5a44', gap: 0.06,  spin: -0.1, lid: 0.2,  brow: 0.01,  browTilt: 0.22,  mouth: { triste: 1 },      tilt: -0.1,  gaze: 'down',   breathe: 0.6, pulse: 0.4, particles: 0,   saturation: 0.8 },
  offline:   { glow: '#8fa39b', gap: 0.012, spin: 0.03, lid: 0.55, brow: -0.01, browTilt: 0.05,  mouth: {},                 tilt: 0,     gaze: 'down',   breathe: 0.7, pulse: 0,   particles: 0,   saturation: 0.25 },
  paused:    { glow: '#6f8a80', gap: 0,     spin: 0,    lid: 1,    brow: -0.02, browTilt: 0.03,  mouth: {},                 tilt: 0.08,  gaze: 'none',   breathe: 0.8, pulse: 0,   particles: 0,   saturation: 0.55 },
};

/**
 * Pastelki brand tokens, mirrored from pastelki `frontend/src/brand/tokens.ts` (docs/BRAND.md §5, §12).
 * Apps copy the hexes on purpose (BRAND.md allows it); change them there first, then here.
 */
import { Platform } from 'react-native';
import { Easing, ReduceMotion } from 'react-native-reanimated';

export const ink = { DEFAULT: '#4B4453', soft: '#6E6677', faint: '#6F6879', deep: '#3F3946' } as const;

export const cream = { DEFAULT: '#FFF8EC', 50: '#FFFCF6', 200: '#FDEFD7', 300: '#F8E2BE' } as const;

export const accents = {
  berry: { DEFAULT: '#E5534B', deep: '#C23A33', soft: '#F7B7B1', tint: '#FDE7E4' },
  sun: { DEFAULT: '#F6C945', deep: '#8A6400', soft: '#FBE59E', tint: '#FEF6D8' },
  sky: { DEFAULT: '#4A90D9', deep: '#2F6DB3', soft: '#A9CDF1', tint: '#E3F0FC' },
  leaf: { DEFAULT: '#5BB36A', deep: '#367842', soft: '#AEDDB5', tint: '#E3F4E5' },
  peach: { DEFAULT: '#F28C38', deep: '#A8560F', soft: '#F9C79A', tint: '#FDEBDB' },
  plum: { DEFAULT: '#9B6BC9', deep: '#7E52B3', soft: '#D2BDE8', tint: '#F0E8F8' },
  rose: { DEFAULT: '#F29BB8', deep: '#B5446D', soft: '#F8CADA', tint: '#FDEBF1' },
} as const;

export type Accent = keyof typeof accents;
export const ACCENT_NAMES = Object.keys(accents) as Accent[];

/** The seven bright house colours, in wordmark order — confetti, glitter, bars. */
export const RAINBOW = [
  accents.berry.DEFAULT,
  accents.peach.DEFAULT,
  accents.sun.DEFAULT,
  accents.leaf.DEFAULT,
  accents.sky.DEFAULT,
  accents.plum.DEFAULT,
  accents.rose.DEFAULT,
] as const;

/** Pastel washes (the `soft` step) — backgrounds of tiles and scenes. */
export const SOFT = ACCENT_NAMES.map((a) => accents[a].soft);

/** The pastel meadow of the channel banner (BRAND.md §11). */
export const meadow = {
  sky: '#DCEEFA',
  blush: '#FDE6EE',
  hillFar: '#CFE8C4',
  hillNear: '#BADDAE',
} as const;

/** Night palette for the sky screen: ink-based, never pure black. */
export const night = { top: '#2E2A3A', bottom: '#4B4453', star: '#FFF4D6' } as const;

/** BRAND.md §12: 150 / 250 / 400 / 600 ms, eased, springs with ≤ ~10 % overshoot. */
export const MOTION = {
  touch: 150,
  fast: 250,
  base: 400,
  slow: 600,
  easing: Easing.inOut(Easing.quad),
  easeOut: Easing.out(Easing.quad),
  /** Gentle spring: ~5 % overshoot. */
  spring: { duration: 450, dampingRatio: 0.8, reduceMotion: ReduceMotion.System },
  /** Magnetic snap into a target. */
  snap: { duration: 380, dampingRatio: 0.85, reduceMotion: ReduceMotion.System },
} as const;

export const FONT = Platform.select({ ios: 'ui-rounded', default: undefined });

export const RADIUS = { tile: 28, card: 28, pill: 999 } as const;

/** BRAND.md §15: touch targets in kids' apps ≥ 64 pt; we aim at ≈ 2 cm (≈ 76 pt on iPhone). */
export const TOUCH = 76;

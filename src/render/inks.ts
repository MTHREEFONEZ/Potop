import { C, tones } from './palette.ts'
import type { Ink } from './spray.ts'

// Materiały: każdy to ciąg odcieni od głębokiego cienia do pełnego światła.

const OUTLINE = C.black

export const SKIN: Ink = { ramp: tones(10, '#4a2430', '#8f563b', '#c98d58', '#e6b685', '#ffe2bd'), edge: tones(2, '#3a1a22', '#3a1a22')[0] }
export const CREASE: Ink = { ramp: tones(3, '#5e2f2c', '#8f563b'), grain: 0.6 }
export const NAIL: Ink = { ramp: tones(5, '#d9a066', '#f6d3b0', '#fff1e0'), grain: 0.3 }
export const WAX: Ink = { ramp: tones(9, '#8a5a3c', '#d9a066', '#eec39a', '#fff0cf', '#ffffff'), edge: tones(2, '#6b3f2c', '#6b3f2c')[0], grain: 0.7 }
export const FUR: Ink = { ramp: tones(11, '#0a080b', '#1c171a', '#352c2c', '#52453f', '#756353', '#a08a70'), edge: OUTLINE, grain: 1.2 }
export const FACE: Ink = { ramp: tones(11, '#0e0b0e', '#241d1f', '#423735', '#64544a', '#8a7562', '#b79f82'), edge: OUTLINE, grain: 1.2 }
export const FLASH: Ink = { ramp: tones(6, '#d95763', '#ffd0c8', '#ffffff'), edge: C.white, glows: true }
export const RAW: Ink = { ramp: tones(8, '#4f1c33', '#93405a', '#cf6f86', '#f0a8b4'), edge: tones(2, '#33101f', '#33101f')[0], grain: 0.7 }
export const MAW: Ink = { ramp: tones(6, '#060204', '#22070d', '#571320'), grain: 0.6 }
export const TONGUE: Ink = { ramp: tones(6, '#6d1b2b', '#ac3232', '#e07a72'), grain: 0.5 }
export const TOOTH: Ink = { ramp: tones(6, '#a08a55', '#e8dba8', '#ffffff'), edge: tones(2, '#4a3a22', '#4a3a22')[0], grain: 0.4 }
export const BONE: Ink = { ramp: tones(8, '#4a4038', '#8d8171', '#cfc4ab', '#f6eed8'), edge: tones(2, '#1d1916', '#1d1916')[0], grain: 0.8 }
export const IRON: Ink = { ramp: tones(8, '#17171c', '#3a3a42', '#696a72', '#a3a9b2', '#dfe6ee'), edge: OUTLINE, grain: 0.7 }
export const STEEL: Ink = { ramp: tones(8, '#3b4452', '#7c8b9a', '#c3d2dd', '#ffffff'), edge: tones(2, '#1a1f2a', '#1a1f2a')[0], grain: 0.4 }
export const WOOD: Ink = { ramp: tones(9, '#22120f', '#4b2a20', '#78462b', '#a2683d', '#cf9559'), edge: OUTLINE, streak: { turn: 0, wide: 0.7, long: 9, depth: 0.3 } }
export const LEATHER: Ink = { ramp: tones(8, '#1f100f', '#45261d', '#6f3f28', '#9a6238'), edge: OUTLINE, grain: 1 }
export const GOLD: Ink = { ramp: tones(9, '#4a2c0c', '#93621a', '#dba425', '#fbe04a', '#fffbd0'), edge: tones(2, '#3a2108', '#3a2108')[0], grain: 0.6 }
export const PIT: Ink = { ramp: [C.black] }

export const FIRE = {
  outer: { ramp: tones(6, '#8c2414', '#d9531e', '#f58a22'), glows: true, grain: 1 },
  inner: { ramp: tones(6, '#f58a22', '#fbc52e', '#fbf236'), glows: true, grain: 0.8 },
  core: { ramp: tones(4, '#fbf07a', '#ffffff'), glows: true, grain: 0.5 },
  coals: { ramp: tones(5, '#5e130d', '#c93c1a', '#fbb040'), glows: true, grain: 1.4 },
} satisfies Record<string, Ink>

export const EYE = {
  red: { ramp: tones(5, '#5e0f17', '#c2282d', '#ff6a3d'), glows: true, grain: 0.5 },
  ember: { ramp: tones(4, '#ff6a2d', '#fbb040', '#ffe27a'), glows: true, grain: 0.4 },
  spark: { ramp: tones(3, '#fbd336', '#fffbd0'), glows: true, grain: 0.3 },
  pale: { ramp: tones(5, '#56657a', '#cbdbfc', '#ffffff'), glows: true, grain: 0.4 },
} satisfies Record<string, Ink>

import { EYE, MAW, PIT } from './inks.ts'
import { C, tones } from './palette.ts'
import { Brush, hash2, type BrushOptions, type Ink, type Surface } from './spray.ts'

// Zwidy: rzeczy, które widzi tylko przerażony gracz. Nie wpływają na zasady gry.

/** Wielkość strachu (0–1), od której pojawiają się kolejne zwidy. */
export const DREAD = { eyes: 0.28, scurry: 0.42, waves: 0.45, watcher: 0.55 } as const

export interface Vision {
  /** 0–1: jak wyraźnie widać zjawę w tej chwili. */
  presence: number
  /** Stała liczba dla tego pojawienia się – losuje miejsce i wygląd. */
  seed: number
  /** 0–1: przebieg pojawienia się. */
  t: number
}

/** Co `period` sekund los decyduje, czy coś się pokaże; `odds` to szansa. */
export function visionNow(time: number, period: number, salt: number, odds: number, length: number): Vision | null {
  const shifted = time + hash2(salt, 3) * period
  const turn = Math.floor(shifted / period)
  if (hash2(turn, salt) >= odds) return null
  const t = ((shifted / period - turn) * period) / length
  if (t >= 1) return null
  return { presence: Math.min(1, t * 6, (1 - t) * 6), seed: turn * 31 + salt, t }
}

/** Para oczu w mroku; mrugają, zanim znikną. */
export function drawLurkingEyes(buffer: Surface, options: BrushOptions, vision: Vision): void {
  const { seed, t, presence } = vision
  const b = new Brush(buffer, options)
  const blink = Math.abs(t - 0.55) < 0.05 || Math.abs(t - 0.68) < 0.03 ? 0.15 : 1
  const open = Math.max(0.15, presence) * blink
  const wide = 4 + hash2(seed, 5) * 5
  const pale = hash2(seed, 6) < 0.4
  const glance = Math.sin(t * 9 + seed) * 1.1
  for (const s of [-1, 1]) {
    b.ellipse(s * wide, 0, 3.4, 2.7 * open, pale ? EYE.pale : EYE.red, 0.4)
    b.ellipse(s * wide + glance, 0, 1.1, 1.9 * open, pale ? PIT : EYE.spark, 0.2)
  }
}

export const WATCHER_HEIGHT = 74

const SHADE: Ink = {
  ramp: tones(8, '#000000', '#0b0912', '#1b1626', '#3b2a4e', '#5e3a72'),
  edge: tones(2, '#2c1c3a', '#2c1c3a')[0],
  streak: { turn: 1.57, wide: 0.9, long: 14, depth: 0.5 },
}

/** Wysoki cień bez twarzy. */
export function drawWatcher(buffer: Surface, options: BrushOptions, vision: Vision, time: number): void {
  const b = new Brush(buffer, { ...options, light: 1, solid: vision.presence, seed: options.seed + Math.floor(time * 9), sun: [0.9, 0.2, 0.2] })
  const reach = Math.sin(time * 1.7) * 1.5
  b.poly([[-10, 0], [10, 0], [6.5, 52], [-6.5, 52]], SHADE, 1.6)
  for (const s of [-1, 1]) {
    b.line(s * 6, 49, s * (15 + reach), 28, 2.4, 1.4, SHADE, 0.8)
    b.line(s * (15 + reach), 28, s * 13, 9 + reach, 1.4, 0.8, SHADE, 0.8)
    for (const c of [-2.4, -0.8, 0.8, 2.4]) b.line(s * 13, 9 + reach, s * 13 + c, 1 + reach, 0.6, 0.15, SHADE, 0.5)
  }
  b.ellipse(0, 61, 6.4, 9.4, SHADE, 0.8)
  b.ellipse(0, 60, 4.8, 7.4, { ramp: [C.black] }, 0.6)
  for (const s of [-1, 1]) b.ellipse(s * 2.4, 63, 1.3, 1.8, EYE.pale, 0.3)
  if (vision.seed % 2) b.ellipse(0, 55.6, 2.2, 1 + vision.t * 3.6, MAW, 0.4)
}

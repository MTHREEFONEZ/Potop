import { DURATION } from '../game/config.ts'
import type { Phase } from '../game/types.ts'
import { smooth } from './camera.ts'
import { drawEmber } from './effects.ts'
import { tones } from './palette.ts'
import { Brush, hash2, type Ink, type PixelBuffer } from './spray.ts'

// Egzorcyzm czasoprzestrzenny: przebieg wbijania gwoździa i zegar, który cofa się przed oczami.

type Nail = Extract<Phase, { name: 'nail' }>

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))

/** Uderzenia w gwóźdź i chwila, od której czas biegnie wstecz (w ms od początku etapu). */
const TIMES = {
  shallow: { hits: [1000], back: 1300 },
  through: { hits: [950, 1550], back: 1950 },
} as const
/** Tyle przed końcem etapu ręce opadają. */
const DROPS = 480

/** Kiedy młot spada na gwóźdź i kiedy czas zaczyna się cofać. */
export const hitsOf = ({ through }: Nail) => TIMES[through ? 'through' : 'shallow']

export interface NailMove {
  /** 0–1: jak wysoko są ręce. */
  raised: number
  /** 0–1: jak głęboko wszedł gwóźdź: 1 to koniec tego wbicia. */
  drive: number
  /** Jak daleko odsunięta jest pięść: 0–1 to zamach przed uderzeniem, a po ostatnim cofa się dalej i odsłania gwóźdź. */
  wound: number
  /** Ile ms minęło od ostatniego uderzenia; przed pierwszym ujemne. */
  since: number
  /** 0–1: jak daleko cofnął się już czas; −1, dopóki biegnie naprzód. */
  rewind: number
}

export function nailMove(nail: Nail, elapsed: number): NailMove {
  const { through } = nail
  const { hits, back } = hitsOf(nail)
  const whole = through ? DURATION.nailThrough : DURATION.nail
  const done = hits.filter((at) => elapsed >= at).length
  const next = hits[done]
  const last = done > 0 ? hits[done - 1] : hits[0]
  const step = smooth((elapsed - last) / 90) / hits.length
  return {
    raised: smooth((elapsed - 80) / 520) * (1 - smooth((elapsed - whole + DROPS) / 380)),
    drive: done === 0 ? 0 : (done - 1) / hits.length + step,
    wound: next === undefined ? smooth((elapsed - last - 160) / 420) * 5 : smooth((elapsed - next + 420) / 300) * (1 - smooth((elapsed - next + 90) / 90)),
    since: elapsed - last,
    rewind: elapsed < back ? -1 : clamp01((elapsed - back) / (whole - back)),
  }
}

const FROST: Ink = { ramp: tones(4, '#2b4f8f', '#74a9e8', '#d8f1ff'), glows: true, grain: 0.7 }
const FROST_DIM: Ink = { ramp: tones(3, '#24335f', '#42689e', '#74a9e8'), glows: true, grain: 1 }
const PAST = tones(4, '#3c58a8', '#7fb4f0', '#d8f1ff', '#ffffff')

/** Tarcza zegara, której wskazówki pędzą wstecz, i drobiny wracające do środka. */
export function drawRewind(buffer: PixelBuffer, x: number, y: number, radius: number, t: number, scale: number): void {
  const shown = smooth(t / 0.16) * (1 - smooth((t - 0.8) / 0.2))
  if (shown <= 0) return
  // Czas rusza w tył powoli, pędzi, a na końcu staje.
  const spun = smooth(t) * Math.PI * 2
  const b = new Brush(buffer, { x, y, scale: 1, seed: 71, visible: (px, py) => hash2(px >> 1, py >> 1) < shown })
  const at = (angle: number, far: number): [number, number] => [Math.sin(angle) * radius * far, Math.cos(angle) * radius * far]
  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * Math.PI * 2 - spun * 0.5
    const long = i % 5 === 0
    b.line(...at(angle, long ? 0.84 : 0.93), ...at(angle, 1), scale * (long ? 1.1 : 0.45), scale * (long ? 1.1 : 0.45), long ? FROST : FROST_DIM, 0.3)
  }
  for (const [turns, far, wide] of [[1, 0.52, 1.5], [6, 0.78, 0.9]]) {
    const angle = -spun * turns
    // Za wskazówką zostają jej cienie z chwil, które właśnie znikają.
    for (let ghost = 3; ghost >= 0; ghost--) b.line(...at(angle + ghost * 0.13, 0.06), ...at(angle + ghost * 0.13, far), scale * wide, scale * 0.3, ghost ? FROST_DIM : FROST, 0.3)
  }
  for (let i = 0; i < 90; i++) {
    const age = (t * (1.6 + hash2(i, 72)) + hash2(i, 73)) % 1
    const far = (1 - age) * radius * (1.1 + hash2(i, 74) * 0.9)
    const angle = hash2(i, 75) * Math.PI * 2 - age * 2.4
    if (hash2(i, 76) < shown) drawEmber(buffer, x + Math.sin(angle) * far, y - Math.cos(angle) * far, scale * 1.5, 1 - age, PAST)
  }
}

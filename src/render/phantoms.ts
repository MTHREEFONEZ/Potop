import type { Phase, ScareKind } from '../game/types.ts'
import { DURATION } from '../game/config.ts'
import { smooth } from './camera.ts'
import { EYE, PIT, TOOTH } from './inks.ts'
import { C, tones, type Color } from './palette.ts'
import { Brush, hash2, type BrushOptions, type Ink, type PixelBuffer } from './spray.ts'

// Zjawy totalnego lęku. Rysujemy je tuż przed oczami gracza, na pierwszym planie.

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/** Barwy dymu: od czerni przez fiolet do bladych drobin na brzegu. */
const SMOKE: readonly Color[] = tones(5, '#000000', '#0c0712', '#22132f', '#46285c', '#76428a')

/** Kłąb dymu z pojedynczych twardych pikseli: gęsty w środku, rozsypany na brzegu. */
export function spraySmoke(buffer: PixelBuffer, x: number, y: number, rx: number, ry: number, thick: number, frame: number): void {
  const fromX = Math.max(0, Math.floor(x - rx))
  const toX = Math.min(buffer.width - 1, Math.ceil(x + rx))
  const fromY = Math.max(0, Math.floor(y - ry))
  const toY = Math.min(buffer.height - 1, Math.ceil(y + ry))
  for (let py = fromY; py <= toY; py++) {
    for (let px = fromX; px <= toX; px++) {
      const far = Math.hypot((px - x) / rx, (py - y) / ry)
      if (far >= 1) continue
      const lump = Math.sin(px * 0.21 + frame * 0.7) * Math.sin(py * 0.17 - frame * 0.5) * 0.22
      const cover = (1 - far) * 1.9 * thick + lump * thick
      const noise = hash2(px + frame * 131, py)
      if (noise > cover) continue
      const rim = clamp01(1.25 - cover) * 3.4 + (hash2(px, py + frame * 71) - 0.5) * 1.6
      buffer.set(px, py, SMOKE[Math.max(0, Math.min(4, Math.round(rim)))])
    }
  }
}

export interface PhantomStance {
  /** Środek od środka ekranu, w ułamkach jego wysokości. */
  x: number
  y: number
  /** 1 – zjawa wypełnia większość ekranu. */
  size: number
  /** 0–1: rozwarcie paszczy albo palców. */
  open: number
  /** 1 – cała, 0 – rozwiana. */
  solid: number
}

/** Gdzie jest zjawa w danej chwili; null, gdy jej nie widać. `side` to strona, z której uderza niezauważona. */
export function phantomStance(phase: Phase, elapsed: number, side: number): PhantomStance | null {
  switch (phase.name) {
    case 'scareLeap': {
      // Najpierw ledwie majaczy w dymie, potem nagle jest tuż przed twarzą.
      const t = elapsed / DURATION.scareLeap
      const jump = clamp01((t - 0.42) / 0.2)
      const settle = smooth((t - 0.66) / 0.34)
      return {
        x: Math.sin(elapsed * 0.05) * 0.012 * jump,
        y: -0.06,
        size: mix(mix(0.24, 1.25, jump * jump), 0.78, settle),
        open: mix(0.1, 1, jump) - settle * 0.5,
        solid: clamp01(t * 3.4),
      }
    }
    case 'dodge': {
      const t = elapsed / 1000
      return { x: Math.sin(t * 2.3) * 0.07, y: -0.07 + Math.sin(t * 3.1) * 0.02, size: 0.76 + t * 0.09, open: 0.35 + clamp01(t / 2) * 0.5, solid: 1 }
    }
    case 'dodgeResult': {
      const t = clamp01(elapsed / DURATION.dodgeResult)
      if (phase.outcome !== 'dodged') return { x: 0, y: -0.04, size: 0.95 + t * 0.5, open: 1, solid: 1 }
      const way = phase.attack % 2 ? -1 : 1
      const pass = Math.sin(t * Math.PI)
      return { x: pass * 0.62 * way, y: -0.05 + pass * 0.05, size: 0.86 + pass * 0.45, open: 1 - t * 0.6, solid: 1 }
    }
    case 'scareHit': {
      const t = elapsed / DURATION.scareHit
      const strike = clamp01(elapsed / 150)
      const gone = clamp01((t - 0.36) / 0.45)
      return {
        x: phase.seen ? 0 : mix(side * 1.15, side * 0.24, strike) + side * gone * 0.35,
        y: -0.02,
        size: mix(0.9, 1.6, strike) - gone * 0.3,
        open: 1 - smooth((elapsed - 170) / 200) * 0.85,
        solid: 1 - gone,
      }
    }
    case 'scareGone': {
      const t = elapsed / DURATION.scareGone
      return { x: 0, y: -0.07 - t * 0.12, size: 0.78 + t * 0.5, open: 0.9, solid: 1 - clamp01(t * 1.3) }
    }
    default:
      return null
  }
}

/** Rysuje zjawę razem z jej dymem. Jednostka rysunku to 1/100 wysokości ekranu przy pełnej wielkości. */
export function drawPhantom(buffer: PixelBuffer, scare: ScareKind, stance: PhantomStance, time: number): void {
  const { width, height } = buffer
  const { size, solid, open } = stance
  if (solid <= 0) return
  const x = width / 2 + stance.x * height
  const y = height * (0.5 + stance.y)
  const scale = (height / 100) * size
  const frame = Math.floor(time * 10)
  spraySmoke(buffer, x, y, 62 * scale, 54 * scale, (0.35 + solid * 0.5) * Math.min(1, solid * 2), frame)
  const options: BrushOptions = { x, y, scale, seed: 17 + frame, solid: Math.min(1, solid * 1.2), light: 1, sun: [0.1, 0.55, 0.7] }
  DRAW[scare](buffer, options, open, time)
}

const PALLOR: Ink = { ramp: tones(6, '#1a1420', '#4a4456', '#8f8a98', '#cfc9cf', '#fff6ea'), edge: C.black, grain: 1.2 }
const VEINS: Ink = { ramp: tones(2, '#5a4a6a', '#6d5a7c') }
const SHADE: Ink = { ramp: tones(5, '#000000', '#0b0710', '#1d1228', '#3a2350', '#5e3a72'), edge: tones(2, '#4a2c60', '#4a2c60')[0], grain: 1.4 }
const GULLET: Ink = { ramp: tones(4, '#050102', '#22060c', '#5a101c', '#8a1c28'), grain: 1 }

/** Blada twarz z czarnymi oczodołami i szczęką, która opada coraz niżej. */
function drawWraith(buffer: PixelBuffer, options: BrushOptions, open: number, time: number): void {
  const b = new Brush(buffer, options)
  const jaw = 6 + open * 22
  // Rozwiane włosy.
  for (let i = 0; i < 13; i++) {
    const t = i / 12 - 0.5
    const wave = Math.sin(time * 5 + i * 1.7) * 3
    b.line(t * 40, 20 - Math.abs(t) * 12, t * 78 + wave, -20 - hash2(i, 5) * 26, 3.2, 0.4, SHADE, 1)
  }
  b.ellipse(0, 10, 20, 24, PALLOR, 0.6)
  b.poly([[-15, 4], [15, 4], [9, -14 - jaw], [-9, -14 - jaw]], PALLOR, 0.6)
  for (const s of [-1, 1]) {
    b.ellipse(s * 8.6, 11, 6.4, 7.6 + open * 2, PIT, 0.5)
    b.ellipse(s * 8.2, 10, 1.3, 1.5, EYE.pale, 0.2)
    b.line(s * 9, 2, s * 7, -9, 1.1, 0.4, VEINS, 0.6)
    b.line(s * 13, 23, s * 7, 27, 0.6, 0.3, VEINS, 0.6)
  }
  for (const s of [-1, 1]) b.ellipse(s * 1.8, -1, 1.1, 1.8, PIT, 0.2)
  b.ellipse(0, -9 - jaw * 0.42, 7.6 + open * 2, 3 + jaw * 0.62, PIT, 0.5)
  b.ellipse(0, -10 - jaw * 0.6, 5, 1 + jaw * 0.3, GULLET, 0.6)
  for (let i = -2; i <= 2; i++) b.poly([[i * 2.6 - 1.1, -6 + Math.abs(i) * 0.6], [i * 2.6 + 1.1, -6 + Math.abs(i) * 0.6], [i * 2.6, -10 - (i & 1)]], TOOTH, 0.1)
}

/** Las czarnych rąk: wyciągają się od brzegów dymu ku twarzy gracza. */
function drawHands(buffer: PixelBuffer, options: BrushOptions, open: number, time: number): void {
  const b = new Brush(buffer, options)
  const COUNT = 9
  for (let i = 0; i < COUNT; i++) {
    const turn = (i / COUNT) * Math.PI * 2 + 0.35 + Math.sin(time * 1.6 + i * 2) * 0.09
    const near = 12 + hash2(i, 41) * 12 - open * 5
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    const palmX = cos * near
    const palmY = sin * near
    b.line(cos * 62, sin * 58, cos * (near + 16) + sin * 3, sin * (near + 16) - cos * 3, 5.4, 3.2, SHADE, 0.9)
    b.line(cos * (near + 16) + sin * 3, sin * (near + 16) - cos * 3, palmX, palmY, 3.2, 3.6, SHADE, 0.8)
    b.ellipse(palmX, palmY, 5, 4.6, SHADE, 0.7)
    for (let finger = -2; finger <= 2; finger++) {
      const spread = finger * (0.3 + open * 0.22)
      const fx = -Math.cos(turn + spread)
      const fy = -Math.sin(turn + spread)
      const long = 9 - Math.abs(finger) * 1.3
      const curl = Math.sin(time * 6 + i + finger) * 0.8
      b.line(palmX + fx * 3, palmY + fy * 3, palmX + fx * long + curl, palmY + fy * long, 1.5, 1, SHADE, 0.4)
      b.line(palmX + fx * long + curl, palmY + fy * long, palmX + fx * (long + 4), palmY + fy * (long + 4), 0.9, 0.15, PALLOR, 0.2)
    }
  }
  // Pośrodku czuwa kilka par oczu.
  for (const [x, y, r] of [[-7, 4, 2.4], [6, 7, 2], [1, -6, 2.8]]) {
    for (const s of [-1, 1]) {
      b.ellipse(x + s * r * 1.5, y, r * 0.9, r * 0.6, EYE.red, 0.3)
      b.ellipse(x + s * r * 1.5, y, r * 0.35, r * 0.35, EYE.spark, 0.1)
    }
  }
}

/** Sama paszcza: dwa rzędy krzywych kłów, a nad nimi troje ślepi. */
function drawMaw(buffer: PixelBuffer, options: BrushOptions, open: number, time: number): void {
  const b = new Brush(buffer, options)
  const gap = 5 + open * 21
  b.ellipse(0, 0, 44, 20 + gap, SHADE, 1.4)
  b.ellipse(0, -3, 35, gap + 5, GULLET, 0.8)
  b.ellipse(0, -3, 24, gap * 0.8, PIT, 1.4)
  b.ellipse(Math.sin(time * 7) * 2, -4 - gap * 0.5, 11, 3 + open * 3, { ramp: tones(5, '#3a0c18', '#7a1f2e', '#b8404a'), grain: 1 }, 0.6)
  for (let i = -5; i <= 5; i++) {
    const x = i * 6.2
    const edge = (gap + 4) * Math.sqrt(Math.max(0, 1 - (x / 38) ** 2))
    const long = 9 + hash2(i + 20, 7) * 8
    b.poly([[x - 2.7, edge], [x + 2.7, edge], [x + (hash2(i, 9) - 0.5) * 4, edge - long]], TOOTH, 0.3)
    b.poly([[x - 2.5, -6 - edge], [x + 2.5, -6 - edge], [x + (hash2(i, 11) - 0.5) * 4, -6 - edge + long * 0.85]], TOOTH, 0.3)
  }
  for (const [x, y, r] of [[-20, 27, 4.6], [19, 28, 4.2], [1, 35, 3.4]]) {
    b.ellipse(x, y + open * 5, r * 1.3, r, EYE.red, 0.5)
    b.ellipse(x, y + open * 5, r * 0.5, r * 0.8, EYE.spark, 0.2)
    b.ellipse(x, y + open * 5, r * 0.16, r * 0.8, PIT, 0.1)
  }
}

const DRAW: Record<ScareKind, typeof drawWraith> = { wraith: drawWraith, hands: drawHands, maw: drawMaw }

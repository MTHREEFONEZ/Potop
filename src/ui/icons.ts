import { BONE, EYE, GOLD, IRON, LEATHER, PIT, WAX } from '../render/inks.ts'
import { C, dim, tones, type Color } from '../render/palette.ts'
import { sprayLine } from '../render/plan.ts'
import { Brush, hash2, type BrushOptions, type Ink, type PixelBuffer } from '../render/spray.ts'
import { drawFlame, drawKey } from '../render/sprites.ts'

// Rysunki interfejsu. Wymiary są w jednostkach --u, a `unit` mówi, ile pikseli ma jednostka.

/** Pędzel z punktem (0, 0) na środku dolnej krawędzi obrazka. */
const footed = (buffer: PixelBuffer, unit: number, extra: Partial<BrushOptions> = {}): Brush =>
  new Brush(buffer, { x: buffer.width / 2, y: buffer.height, scale: unit, seed: 5, ...extra })

const SHADOW: Ink = { ramp: [C.black] }

const FLESH: Ink = { ramp: tones(9, '#5a0f1e', '#a3222f', '#d9434d', '#ff8d80'), grain: 0.5 }
const HOLLOW: Ink = { ramp: tones(5, '#0c0709', '#1d1115', '#2f1a1c'), grain: 0.8 }
const RIM: Ink = { ramp: [dim(C.red, 0.62)] }
const DRY_RIM: Ink = { ramp: [dim(C.brown, 0.8)] }

export const HEART_SIZE = [11, 10] as const
export const SMALL_HEART_SIZE = [7, 6.4] as const

/** Serce na całe płótno, więc to samo służy graczowi i szczurowi. Puste ma tylko brzeg. */
export function drawHeart(buffer: PixelBuffer, full: boolean): void {
  const b = footed(buffer, buffer.width / 11)
  const shape = (ink: Ink, inset: number) => {
    for (const s of [-1, 1]) b.ellipse(s * 2.55, 6.7, 2.95 - inset, 2.9 - inset, ink, 0.15)
    b.poly([[-5.2 + inset * 1.2, 6], [5.2 - inset * 1.2, 6], [0.5, 0.4 + inset * 1.4], [-0.5, 0.4 + inset * 1.4]], ink, 0.15)
  }
  shape(full ? RIM : DRY_RIM, 0)
  shape(full ? FLESH : HOLLOW, 0.8)
  if (!full) return
  b.ellipse(0, 5.2, 3.4, 2.7, FLESH, 0.3)
  b.ellipse(-2.8, 7.6, 1.05, 0.75, { ramp: tones(2, '#ffd9d2', '#ffffff') }, 0.2)
}

export const BOOT_SIZE = [10, 8] as const

export function drawBoot(buffer: PixelBuffer, unit: number, ready: boolean): void {
  const b = footed(buffer, unit)
  const hide: Ink = ready
    ? { ramp: tones(8, '#20401a', '#46802a', '#7cc844', '#c9f58c'), grain: 0.6 }
    : { ramp: tones(5, '#0d1210', '#1c2422', '#2e3835'), grain: 0.8 }
  const sole: Ink = { ramp: ready ? tones(3, '#16260f', '#2c4a1c') : tones(3, '#080b0a', '#151b19') }
  b.poly([[-4, 7.8], [0.6, 7.8], [1.2, 3], [-3.8, 3]], hide, 0.2)
  b.poly([[-3.9, 3.8], [1.2, 3.8], [4.2, 2.8], [4.6, 1.2], [-3.9, 1.2]], hide, 0.2)
  b.rect(-4.4, 6.6, 1, 7.9, hide, 0.2, 0.2)
  b.rect(-4.2, 0.1, 4.8, 1.2, sole, 0.15)
  if (ready) for (const y of [5.6, 4.4]) b.line(-0.4, y, 1, y - 0.2, 0.2, 0.2, sole, 0.1)
}

export const STAR_SIZE = [7, 7] as const

export function drawStar(buffer: PixelBuffer, unit: number): void {
  const b = footed(buffer, unit, { y: buffer.height / 2 })
  const at = (turn: number, r: number): [number, number] => [Math.sin((turn * Math.PI) / 5) * r, Math.cos((turn * Math.PI) / 5) * r]
  const arms = (ink: Ink, r: number) => {
    for (let i = 0; i < 5; i++) b.poly([[0, 0], at(i * 2 - 1, r * 0.46), at(i * 2, r), at(i * 2 + 1, r * 0.46)], ink, 0.1, i % 2 ? -0.08 : 0.08)
  }
  arms({ ramp: [dim(C.gold, 0.7)] }, 3.7)
  arms({ ...GOLD, edge: undefined }, 2.9)
}

export const FEAR_SIZE = [66, 9] as const

/** Wskaźnik strachu: oko, które otwiera się coraz szerzej, i pasek kresek. */
export function drawFear(buffer: PixelBuffer, unit: number, fear: number, max: number, time: number): void {
  const level = fear / max
  const terror = fear >= max
  const shake = terror ? (Math.floor(time * 11) % 2) * 0.5 : 0
  const lid: Ink = { ramp: terror ? tones(4, '#6e1620', '#d03a3f') : level >= 0.6 ? tones(4, '#6d2f63', '#d77bba') : tones(4, '#3c2350', '#8a55a4') }
  const eye = new Brush(buffer, { x: (5.5 + shake) * unit, y: 4.5 * unit, scale: unit, seed: 5 })
  const open = 0.7 + level * 2.5
  eye.ellipse(0, 0, 5.4, open + 1.1, lid, 0.2)
  eye.ellipse(0, 0, 4.5, open, { ramp: terror ? tones(4, '#c98a2a', '#fbe04a') : tones(4, '#8f9cb8', '#eef4ff') }, 0.15)
  eye.ellipse(0, 0, Math.min(1.9, open), Math.min(1.9, open), lid, 0.1)
  eye.ellipse(0, 0, 0.5 + (1 - level) * 0.6, Math.min(open, 1.1), SHADOW, 0.1)
  eye.ellipse(-0.8, 0.7, 0.45, 0.45, EYE.pale, 0.05)

  const step = (FEAR_SIZE[0] - 14) / max
  const bar = new Brush(buffer, { x: 0, y: buffer.height, scale: unit, seed: 9 })
  for (let i = 0; i < max; i++) {
    const x = 14 + i * step
    const high = i / max >= 0.6
    const full: Ink = {
      ramp: terror ? tones(6, '#5a0f1e', '#ac3232', '#ff7a6a') : high ? tones(6, '#5b2352', '#b95a9c', '#f3a8d8') : tones(6, '#2b1a40', '#76428a', '#b684cc'),
      grain: 0.8,
    }
    bar.rect(x, 1 - shake, x + step - 1, 8 - shake, { ramp: [dim(C.moss, 0.75)] }, 0.1)
    bar.rect(x + 0.7, 1.7 - shake, x + step - 1.7, 7.3 - shake, i < fear ? full : { ramp: tones(3, '#060808', '#141a18') }, 0.15)
  }
}

export const CANDLE_SIZE = [10, 22] as const

/** Świeca gracza: płonie albo tylko dymi. */
export function drawCandle(buffer: PixelBuffer, unit: number, lit: boolean, time: number): void {
  const b = footed(buffer, unit, { light: lit ? 1 : 0.55 })
  b.ellipse(0, 1.5, 4.6, 1.5, IRON, 0.2)
  b.line(0, 2.4, 0, 11, 2, 2, WAX, 0.2)
  b.line(-1.5, 11.4, -1.6, 7.4, 0.6, 0.8, WAX, 0.2)
  b.line(0, 12, 0, 13.6, 0.32, 0.32, SHADOW, 0.1)
  if (lit) {
    drawFlame(buffer, { x: buffer.width / 2, y: buffer.height, scale: unit, seed: 5 }, 0, 13, 3.7, time, 4)
    return
  }
  // Czerwona kropka na knocie i wijący się dym.
  b.ellipse(0, 13.6, 0.6, 0.6, EYE.red, 0.1)
  for (let i = 0; i < 6; i++) {
    const age = (time * 0.35 + i / 6) % 1
    b.ellipse(Math.sin(age * 6 + time) * 1.6 * age, 14.4 + age * 7, 0.5 + age, 0.7 + age, { ramp: tones(2, '#9a98a4', '#c6c4cc'), alpha: (1 - age) * 0.7, glows: true }, 0.4)
  }
}

export function drawKeyIcon(buffer: PixelBuffer, unit: number): void {
  drawKey(buffer, { x: buffer.width / 2 - unit, y: buffer.height / 2 + 4 * unit, scale: 0.86 * unit, seed: 5 }, -0.6)
}

/** Ramka okna „psiknięta" sprayem: jasna kreska, a pod nią cień. */
export function drawFrame(buffer: PixelBuffer, color: Color, seed: number): void {
  const right = buffer.width - 2
  const bottom = buffer.height - 2
  const box = (inset: number, ink: Color, from: number) => {
    sprayLine(buffer, inset, inset, right - inset, inset, ink, from)
    sprayLine(buffer, inset, bottom - inset, right - inset, bottom - inset, ink, from + 1)
    sprayLine(buffer, inset, inset, inset, bottom - inset, ink, from + 2)
    sprayLine(buffer, right - inset, inset, right - inset, bottom - inset, ink, from + 3)
  }
  box(2, dim(color, 0.4), seed + 10)
  box(0, color, seed)
}

const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, 0]],
  2: [[-1, 1], [1, -1]],
  3: [[-1, 1], [0, 0], [1, -1]],
  4: [[-1, 1], [1, 1], [-1, -1], [1, -1]],
  5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]],
}

export type DieOwner = 'player' | 'rat'

/**
 * Kostka. `spin` to obrót w radianach (0 = leży płasko). Ścianka 0 na kostce
 * szczura oznacza pudło i jest narysowana jako krzyżyk.
 */
export function drawDie(buffer: PixelBuffer, unit: number, owner: DieOwner, face: number, spin: number): void {
  const player = owner === 'player'
  const half = 11.5
  const at = { x: buffer.width / 2, y: buffer.height / 2 - unit, scale: unit, turn: spin }
  const body: Ink = player
    ? { ...BONE, ramp: tones(9, '#6d6250', '#b9ab8d', '#efe4c6', '#ffffff') }
    : { ...LEATHER, ramp: tones(9, '#1c0d10', '#4a1f22', '#7a3531', '#a95a48'), grain: 1.2 }
  const plate = (b: Brush, r: number, ink: Ink, tilt: number) => {
    const c = r - 2.6
    b.poly([[-c, -r], [c, -r], [r, -c], [r, c], [c, r], [-c, r], [-r, c], [-r, -c]], ink, 0.2, tilt)
  }
  // Ciemniejszy bok wystaje spod spodu, więc kostka ma grubość.
  plate(new Brush(buffer, { ...at, y: at.y + 2.6 * unit, seed: 3, light: 0.5 }), half + 0.6, body, -0.2)
  const b = new Brush(buffer, { ...at, seed: 3 })
  plate(b, half + 0.6, body, -0.18)
  plate(b, half - 1.2, { ...body, edge: undefined }, 0.12)
  if (face === 0) {
    const cross: Ink = { ramp: tones(5, '#4b4550', '#8f8a92', '#cfcbd2'), edge: C.black }
    for (const s of [-1, 1]) b.line(-5, -5 * s, 5, 5 * s, 1.6, 1.6, cross, 0.2)
    return
  }
  const pip: Ink = player ? { ramp: tones(4, '#000000', '#2b2430') } : { ...GOLD, edge: undefined }
  for (const [u, v] of PIPS[face]) {
    b.ellipse(u * 6.2, v * 6.2, 2.3, 2.3, player ? pip : SHADOW, 0.1)
    if (!player) b.ellipse(u * 6.2, v * 6.2, 1.8, 1.8, pip, 0.1)
    else b.ellipse(u * 6.2 + 0.5, v * 6.2 - 0.7, 1, 0.7, { ramp: tones(2, '#4a4152', '#4a4152') }, 0.1)
  }
}

/** Klawisz do wciśnięcia przy uniku (sama litera jest tekstem na wierzchu). */
export function drawKeycap(buffer: PixelBuffer, unit: number, color: Color): void {
  const b = footed(buffer, unit)
  const stone: Ink = { ramp: tones(7, '#17171d', '#2c2c35', '#474752', '#6b6b78'), grain: 0.9 }
  const bright: Ink = { ramp: [dim(color, 0.6), dim(color, 0.8), color] }
  b.poly([[-15.5, 1], [15.5, 1], [16.2, 3], [16.2, 32], [14.5, 33.4], [-14.5, 33.4], [-16.2, 32], [-16.2, 3]], bright, 0.25)
  b.rect(-15, 2.2, 15, 7, { ramp: tones(4, '#0b0b10', '#1d1d25') }, 0.2)
  b.rect(-15, 6.4, 15, 32.2, stone, 0.2, -0.06)
  b.rect(-12.4, 9, 12.4, 30.2, { ...stone, ramp: tones(6, '#101015', '#1e1e26', '#30303a') }, 0.3)
  for (let i = 0; i < 26; i++) {
    b.ellipse((hash2(i, 61) - 0.5) * 23, 10 + hash2(i, 62) * 19, 0.35, 0.35, i % 3 ? PIT : bright, 0.1)
  }
}

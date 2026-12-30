import type { Prop } from './geometry.ts'
import { drawCandleSleeve, type Outfit } from './hands.ts'
import { BONE, FIRE, GOLD, IRON, NAIL, PIT, WAX, WOOD } from './inks.ts'
import { C, tones } from './palette.ts'
import { Brush, hash2, wave, type BrushOptions, type Ink, type PixelBuffer, type Stamp, type Surface } from './spray.ts'

// Każdy rysunek ma punkt (0, 0) na środku podstawy, a oś y idzie w górę.

/** Światło ognia: najjaśniej jest w środku, a brzegi ciemnieją. */
const INNER_GLOW = [0, -0.25, 0.97] as const

/** Płomień. `bend` od -1 do 1 kładzie go na wietrze, `size` 0 oznacza, że zgasł. */
export function drawFlame(buffer: Surface, options: BrushOptions, x: number, y: number, size: number, time: number, seed: number, bend = 0): void {
  if (size <= 0.2) return
  const b = new Brush(buffer, { ...options, sun: INNER_GLOW, seed: options.seed + Math.floor(time * 9) * 13 })
  const lean = (wave(time * 4, seed) - 0.5) * size * 0.45 + bend * size * 1.7
  const tall = size * (1.45 + wave(time * 6, seed + 1) * 0.5) * (1 - Math.abs(bend) * 0.45)
  const lick = (part: number, wide: number, ink: Ink) => {
    const midX = x + lean * 0.35 * part
    const midY = y + tall * 0.4 * part
    b.ellipse(x + lean * 0.08, y + size * 0.34 * part, size * 0.5 * wide, size * 0.42 * part, ink, 0.6)
    b.line(x, y + size * 0.3 * part, midX, midY, size * 0.48 * wide, size * 0.36 * wide, ink, 0.6)
    b.line(midX, midY, x + lean * part, y + tall * part, size * 0.36 * wide, size * 0.04, ink, 0.6)
  }
  lick(1, 1, FIRE.outer)
  lick(0.76, 0.7, FIRE.inner)
  lick(0.46, 0.42, FIRE.core)
}

export function drawTorch(buffer: Surface, options: BrushOptions, time: number, seed: number): void {
  const b = new Brush(buffer, { ...options, sun: [0.1, 0.85, 0.5] })
  // Kuty uchwyt, drzewce i kosz z żarem.
  b.line(0, 0.6, 0, -3.4, 0.9, 0.5, IRON)
  b.line(-2.2, 1.4, 2.2, 1.4, 0.7, 0.7, IRON)
  b.poly([[-1.5, 0], [1.5, 0], [1.9, 5], [-1.9, 5]], WOOD)
  b.poly([[-2.2, 3.6], [2.2, 3.6], [3.7, 7], [-3.7, 7]], IRON)
  for (const s of [-2.2, 0, 2.2]) b.line(s * 0.7, 3.8, s * 1.35, 7.6, 0.35, 0.35, IRON, 0.2)
  b.ellipse(0, 7, 3, 1, FIRE.coals, 0.5)
  drawFlame(buffer, options, 0, 6.6, 4.4, time, seed)
  // Iskry unoszące się z ognia.
  const spark = new Brush(buffer, options)
  for (let i = 0; i < 3; i++) {
    const cycle = time * (0.5 + hash2(i, seed) * 0.4) + hash2(i, seed + 1)
    const t = cycle - Math.floor(cycle)
    spark.ellipse(Math.sin(cycle * 5 + i) * 2.2, 12 + t * 10, 0.4 * (1 - t), 0.4 * (1 - t), FIRE.inner, 0.3)
  }
}

const ROCK: readonly Ink[] = [
  { ramp: tones(8, '#0e0d10', '#2b2a2c', '#4f4c4a', '#7b7672', '#a49d96'), edge: C.black, grain: 1.4 },
  { ramp: tones(8, '#100d0e', '#332926', '#5b483f', '#86705f', '#b39c85'), edge: C.black, grain: 1.4 },
]
const LICHEN: Ink = { ramp: tones(5, '#1c2616', '#3f5a2a', '#6f9440'), grain: 1.6 }

/** Kamień o promieniu 1 jednostki. */
export function drawStone(buffer: Surface, options: BrushOptions, seed: number): void {
  const tone = hash2(seed, 1)
  const wide = 0.95 + tone * 0.3
  const tall = 0.75 + tone * 0.2
  const b = new Brush(buffer, { ...options, seed, turn: (hash2(seed, 2) - 0.5) * 0.8 })
  b.ellipse(0, 0, wide, tall, ROCK[seed % 2], 0.8)
  if (tone > 0.55) b.ellipse(-0.25, tall * 0.62, wide * 0.5, tall * 0.26, LICHEN, 1)
}

/** Bok jednostki rysunku ozdoby w płytkach lochu. */
export const PROP_UNIT = 0.0085

/** Ozdoby lochu: czaszki, kości i łańcuchy. */
export function drawProp(buffer: Surface, options: BrushOptions, kind: Prop['kind'], seed: number, time: number): void {
  const b = new Brush(buffer, options)
  const flip = seed % 2 ? 1 : -1
  switch (kind) {
    case 'skull':
      b.poly([[-3.4, 0], [3.4, 0], [3.9, 4.4], [-3.9, 4.4]], BONE)
      b.ellipse(0, 7, 6, 5.4, BONE)
      b.ellipse(-4 * flip, 4.6, 2.2, 1.8, BONE)
      for (const s of [-1, 1]) b.ellipse(s * 2.4 + flip * 0.4, 6, 1.75, 1.9, PIT)
      b.poly([[flip * 0.4 - 0.8, 2.9], [flip * 0.4 + 0.8, 2.9], [flip * 0.4, 4.7]], PIT, 0.2)
      for (const x of [-2, -0.7, 0.7, 2]) b.line(x, 0.3, x, 1.9, 0.16, 0.16, PIT, 0.2)
      b.line(1.5 * flip, 12, 2.8 * flip, 9.2, 0.18, 0.12, PIT, 0.3)
      break
    case 'bones':
      for (const [ax, ay, bx, by] of [[-9, 1.2, 7, 3.6], [-6, 4.4, 8, 1.1], [-2, 1.4, 3, 6.4]]) {
        b.line(ax * flip, ay, bx * flip, by, 0.95, 0.95, BONE)
        for (const [x, y] of [[ax, ay], [bx, by]]) {
          b.ellipse(x * flip, y + 0.8, 1.3, 1.1, BONE)
          b.ellipse(x * flip, y - 0.6, 1.3, 1.1, BONE)
        }
      }
      break
    case 'chains': {
      const sway = Math.sin(time * 0.9 + seed) * 0.5
      for (const [x, links] of [[-5, 6], [5, 8]]) {
        b.ellipse(x, 22, 2, 2, IRON)
        for (let i = 0; i < links; i++) {
          const at = x + (sway * i) / links
          const y = 19.4 - i * 2.7
          b.ellipse(at, y, i % 2 ? 0.7 : 1.6, 1.8, IRON)
          if (i % 2 === 0) b.ellipse(at, y, 0.7, 0.95, PIT, 0.1)
        }
        b.ellipse(x + sway, 18 - links * 2.7, 3, 2.7, IRON)
        b.ellipse(x + sway, 17.7 - links * 2.7, 1.8, 1.5, PIT, 0.2)
      }
      break
    }
  }
}

export const CHEST_WIDTH = 44

/** Skrzynia; `open` od 0 (zamknięta) do 1 (wieko uniesione). Rozsypująca się nie ma już blasku. */
export function drawChest(buffer: Surface, options: BrushOptions, open: number, time: number): void {
  const b = new Brush(buffer, options)
  const lift = open * 13
  const planks = (minX: number, maxX: number, minY: number, maxY: number, count: number, tilt: number) => {
    const tall = (maxY - minY) / count
    for (let i = 0; i < count; i++) b.rect(minX, minY + i * tall, maxX, minY + (i + 1) * tall, WOOD, 0.35, tilt + (i % 2) * 0.05)
  }
  const rivets = (y: number) => {
    for (const x of [-13, 13]) b.ellipse(x, y, 0.75, 0.75, { ...IRON, edge: undefined }, 0.1)
  }

  if (open > 0.05) {
    // Wnętrze i blask złota.
    b.poly([[-19, 13], [19, 13], [21, 17 + lift], [-21, 17 + lift]], PIT)
    const pile = new Brush(buffer, { ...options, light: 1, seed: options.seed + Math.floor(time * 5) })
    pile.ellipse(0, 14, 17, 4.6, { ...GOLD, glows: true, grain: 2.4 }, 0.8)
    for (let i = 0; i < 16; i++) {
      const x = (hash2(i, 5) - 0.5) * 30
      const y = 14 + hash2(i, 6) * 4.4 * (1 - Math.abs(x) / 17)
      pile.ellipse(x, y, 1.9, 1.2, { ...GOLD, glows: true }, 0.2)
    }
  }
  // Wieko: przy otwieraniu odchyla się do tyłu.
  const lidTop = 27 + lift * 0.9
  const lidBottom = 15 + lift
  b.poly([[-21, lidBottom], [21, lidBottom], [20.4, lidTop - 5], [16, lidTop], [-16, lidTop], [-20.4, lidTop - 5]], WOOD, 0.4)
  planks(-20.4, 20.4, lidBottom + 1, lidTop - 4.6, 2, 0.06)
  b.line(-15.6, lidTop - 2.2, 15.6, lidTop - 2.2, 1.9, 1.9, { ...WOOD, edge: undefined }, 0.3)
  for (const x of [-13, 13]) b.rect(x - 1.8, lidBottom, x + 1.8, lidTop - 0.4, IRON)
  b.rect(-21.4, lidBottom - 0.8, 21.4, lidBottom + 1.4, IRON)
  rivets(lidBottom + 4)
  rivets(lidTop - 3)
  // Skrzynia.
  planks(-20, 20, 0, 13, 3, -0.04)
  for (const x of [-13, 13]) b.rect(x - 1.8, 0, x + 1.8, 14, IRON)
  for (const s of [-1, 1]) b.rect(s * 19.4 - 1.2, 0, s * 19.4 + 1.2, 14, IRON)
  b.rect(-20.6, 12.2, 20.6, 14.4, IRON)
  rivets(2.4)
  rivets(9)
  // Zamek.
  if (open < 0.05) {
    b.poly([[-4, 8.4], [4, 8.4], [4.4, 14], [3.2, 17], [-3.2, 17], [-4.4, 14]], GOLD)
    b.ellipse(0, 13.6, 1.3, 1.3, PIT, 0.15)
    b.poly([[-0.9, 10.2], [0.9, 10.2], [0.45, 13.4], [-0.45, 13.4]], PIT, 0.1)
  }
}

export const KEY_WIDTH = 20

/** Klucz leżący poziomo; `tilt` obraca go podczas lotu. */
export function drawKey(buffer: Surface, options: BrushOptions, tilt = 0): void {
  const b = new Brush(buffer, options)
  const cos = Math.cos(tilt)
  const sin = Math.sin(tilt)
  const at = (x: number, y: number): [number, number] => [x * cos - y * sin, 4 + x * sin + y * cos]
  const bar = (x1: number, y1: number, x2: number, y2: number, r: number) => b.line(...at(x1, y1), ...at(x2, y2), r, r, GOLD)
  bar(-3, 0, 9.6, 0, 1)
  bar(9, -0.4, 9, -3.6, 0.9)
  bar(5.8, -0.4, 5.8, -2.8, 0.9)
  bar(-1.6, 1, -1.6, -1, 0.7)
  const [hx, hy] = at(-6, 0)
  b.ellipse(hx, hy, 4.3, 4.3, GOLD)
  b.ellipse(hx, hy, 2, 2, PIT, 0.15)
}

/** Stan świecy w dłoni gracza. */
export interface CandlePose {
  /** 0 – zgaszona, 1 – pali się normalnie. */
  flame: number
  /** Jak mocno wiatr kładzie płomień (-1 do 1). */
  bend: number
  /** Jak jasno jest wokół dłoni (0–1). */
  light: number
}

/** Dłoń ze świecą na pierwszym planie. */
export function drawCandleHand(buffer: PixelBuffer, options: BrushOptions, outfit: Outfit, time: number, pose: CandlePose, stamp: Stamp): void {
  const { x, y, scale } = options
  const level = Math.round(pose.light * 14)
  stamp.draw(
    buffer,
    x,
    y,
    `${outfit.key}|${scale.toFixed(3)}|${level}`,
    { left: 9 * scale, right: 68 * scale, up: 45 * scale, down: 62 * scale },
    (target, ox, oy) => paintCandleHand(new Brush(target, { ...options, x: ox, y: oy, light: level / 14, sun: [-0.42, 0.66, 0.62] }), outfit),
  )
  const wick = { ...options, x: Math.round(x), y: Math.round(y) }
  drawFlame(buffer, wick, 0.2, 40.4, 6.4 * pose.flame, time, 7, pose.bend)
}

function paintCandleHand(b: Brush, outfit: Outfit): void {
  const { skin, cuff } = outfit
  // Rękaw z mankietem i nadgarstek. Sięga daleko poza ekran, bo dłoń unosi się do pochodni.
  drawCandleSleeve(b, outfit)
  b.ellipse(12.5, 11, 8.6, 6.4, skin)
  b.poly([[1.6, 2.6], [23.6, 7.4], [22.8, 13], [0.8, 8.6]], { ramp: cuff, edge: C.black }, 0.4, 0.14)
  for (let i = 0; i < 7; i++) b.ellipse(3.6 + i * 2.9, 4.6 + i * 0.64, 0.4, 0.4, { ramp: [cuff[8]] }, 0.1)
  b.ellipse(9.4, 15.6, 9.2, 7.6, skin)

  // Świeca z zaciekami wosku i stopioną kałużą pod knotem.
  b.line(0, 8, 0, 36, 4.2, 4.2, WAX)
  b.rect(-4.2, 30, 4.2, 38.6, { ...WAX, edge: undefined }, 0.2)
  b.line(0, 30, 0, 36, 4.2, 4.2, WAX)
  for (const [ax, top, end, r] of [[-3.5, 38.4, 27.6, 1.15], [2.9, 38.6, 31.4, 1.2], [0.4, 38.8, 34.6, 1], [-1.6, 38.6, 32.6, 0.8]]) {
    b.line(ax, top, ax * 1.04, end, r * 0.8, r * 1.25, WAX)
  }
  b.ellipse(0, 38.8, 4.5, 1.7, WAX)
  b.ellipse(0, 39, 3, 1, { ramp: tones(4, '#d9a066', '#fbe08a', '#fff7c8'), grain: 0.5 }, 0.3)
  b.line(0, 39, 0.4, 42, 0.42, 0.36, { ramp: tones(3, '#0c0607', '#3a1f1c') }, 0.2)

  // Palce zaciśnięte na świecy.
  for (let i = 0; i < 4; i++) {
    const y = 22 - i * 4.4
    b.line(10.5, y - 1.3, 2.4, y + 0.4, 2.7, 2.5, skin)
    b.line(2.4, y + 0.4, -4.5, y - 0.2, 2.5, 2.1, skin)
    b.line(-3, y + 0.9, 1.6, y + 1.4, 0.45, 0.3, { ...NAIL, edge: undefined }, 0.4)
    b.line(3, y + 1.9, 3.3, y - 0.6, 0.16, 0.12, { ramp: tones(2, '#8f563b', '#8f563b') }, 0.2)
  }
  // Kciuk z paznokciem.
  b.line(14, 17, 8.6, 23.4, 3.4, 2.9, skin)
  b.line(8.6, 23.4, 3.8, 27, 2.9, 2.3, skin)
  b.ellipse(3.9, 27.5, 1.6, 1.15, NAIL)
}

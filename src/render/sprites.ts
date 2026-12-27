import type { Prop } from './geometry.ts'
import { clothOf, drawFolds } from './hands.ts'
import { BONE, EYE, FACE, FIRE, FLASH, FUR, GOLD, IRON, LEATHER, MAW, NAIL, PIT, RAW, SKIN, TONGUE, TOOTH, WAX, WOOD } from './inks.ts'
import { C, tones, type PlayerLook } from './palette.ts'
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

export interface RatPose {
  /** 0 – pysk zamknięty, 1 – szeroko otwarty. */
  jaw: number
  /** Czas w sekundach, porusza ogonem i oddechem. */
  time: number
  /** Trafiony szczur błyska na jasno. */
  hurt?: boolean
  /** Cios łapą: 0 – łapa na ziemi, 0,5 – uniesiona, 1 – po zamachu. */
  swipe?: number
  /** Martwy: zamiast ślepi ma dwa krzyżyki. */
  dead?: boolean
}

export const RAT_WIDTH = 64

const mix = (a: number, b: number, t: number): number => a + (b - a) * t

export function drawRat(buffer: Surface, options: BrushOptions, pose: RatPose): void {
  const { jaw, hurt = false, swipe = 0, dead = false } = pose
  const time = dead ? 0 : pose.time
  const b = new Brush(buffer, options)
  const breath = Math.sin(time * 5) * 0.5
  /** Sierść układa się w kosmyki; `soft` to bryła wewnątrz ciała, bez obrysu. */
  const hair = (ink: Ink, turn: number, depth = 0.42): Ink => (hurt ? FLASH : { ...ink, streak: { turn, wide: 0.55, long: 4, depth } })
  const soft = (ink: Ink, turn: number, depth?: number): Ink => ({ ...hair(ink, turn, depth), edge: undefined })
  const skin = hurt ? FLASH : RAW
  const dark = hurt ? FLASH : PIT

  // Ogon – łysy, w pierścieniach, wygina się jak bicz.
  const whip = Math.sin(time * 4)
  const tail: [number, number][] = [
    [17, 7],
    [27, 5.5 + whip],
    [33.5, 11 + whip * 2],
    [33 + whip * 2, 20],
    [36 + whip * 3, 28],
    [41 + whip * 4, 33],
  ]
  for (let i = 0; i < tail.length - 1; i++) {
    const thick = 2 - i * 0.33
    const [ax, ay] = tail[i]
    const [bx, by] = tail[i + 1]
    const rings: Ink = hurt ? FLASH : { ...RAW, streak: { turn: Math.atan2(by - ay, bx - ax), wide: 12, long: 1.1, depth: 0.3 } }
    b.line(ax, ay, bx, by, thick, thick - 0.33, rings)
  }

  // Garb ze zjeżoną, posklejaną sierścią i wychudzony zad.
  for (let i = 0; i < 15; i++) {
    const t = i / 14
    const x = -17 + t * 38
    const y = 15 + Math.sin(0.25 + t * 2.5) * 23 + breath
    const lean = (x - 2) * 0.24
    b.line(x, y - 5, x + lean, y + 3 + hash2(i, 3) * 4.5, 1.9, 0.15, hair(FUR, 1.4))
  }
  b.ellipse(3, 19 + breath, 20.5, 18.5 + breath, hair(FUR, 1.25), 1.2)
  b.ellipse(17.5, 9.6, 9.5, 9.6, soft(FUR, 0.9), 0.8)
  b.ellipse(-15, 9.6, 8.6, 9.6, soft(FUR, 2.2), 0.8)
  // Stara blizna na boku: łysa skóra i trzy szwy.
  if (!hurt) {
    b.line(13, 24, 18.5, 16, 0.9, 0.7, { ...RAW, edge: undefined }, 0.5)
    for (const [x, y] of [[13.6, 22.6], [15.4, 20], [17.2, 17.4]]) b.line(x - 1.5, y - 0.8, x + 1.5, y + 0.8, 0.22, 0.22, PIT, 0.2)
  }

  // Uszy: małe, odstające na boki i poszarpane.
  for (const s of [-1, 1]) {
    b.poly([[s * 7, 31 + breath], [s * 12.4, 28 + breath], [s * 18.6, 35.4 + breath], [s * 17, 39.6 + breath], [s * 11.6, 40 + breath], [s * 8, 36.5 + breath]], hair(FACE, 1.57, 0.3), 0.8)
    b.poly([[s * 9.4, 31.6 + breath], [s * 12.4, 30.4 + breath], [s * 16.6, 35.6 + breath], [s * 15.4, 38 + breath], [s * 11.8, 38 + breath], [s * 9.4, 35.4 + breath]], { ...skin, edge: undefined }, 0.6)
    b.poly([[s * 9.6, 31.6 + breath], [s * 11.8, 31 + breath], [s * 13.6, 34.4 + breath], [s * 11, 35.4 + breath]], hurt ? FLASH : MAW, 0.7)
    // Wyrwany kawałek ucha.
    b.poly([[s * 14.4, 40.6 + breath], [s * 17.6 + (s > 0 ? 1.6 : 0), 40.4 + breath], [s * 15, 36.8 + breath]], hair(FUR, 1.4), 0.4)
  }

  // Głowa: szerokie czoło zwęża się w długi pysk.
  b.poly([[-12.6, 31.5 + breath], [-6, 35.4 + breath], [6, 35.4 + breath], [12.6, 31.5 + breath], [13, 22 + breath], [6.4, 13 + breath], [-6.4, 13 + breath], [-13, 22 + breath]], hair(FACE, 1.57), 0.9)
  b.ellipse(0, 29.5 + breath, 11, 6.4, soft(FACE, 1.57), 0.8)
  for (const s of [-1, 1]) {
    // Policzki z kłakami sterczącymi na boki.
    b.ellipse(s * 9.2, 20 + breath, 4.8, 5.4, soft(FUR, s > 0 ? 0.3 : 2.8), 0.9)
    for (const dy of [3.4, 0.4, -2.6]) b.line(s * 10, 20 + dy + breath, s * 16.4, 18.4 + dy * 1.5 + breath, 1.7, 0.15, hair(FUR, s > 0 ? 0.2 : 2.9))
  }

  // Pysk: rozwarta paszcza z długimi, żółtymi siekaczami.
  const open = 1.2 + jaw * 7.6
  const mouth = 13.6 - open * 0.5 + breath
  b.poly([[-6.4 - jaw, mouth + 2], [6.4 + jaw, mouth + 2], [4.4 + jaw * 0.6, mouth - open - 1.4], [-4.4 - jaw * 0.6, mouth - open - 1.4]], hair(FACE, 1.57, 0.3), 0.6)
  b.ellipse(0, mouth, 5 + jaw * 1.2, open, hurt ? FLASH : MAW)
  if (jaw > 0.22) {
    b.ellipse(0.4, mouth - open * 0.4, 3, 1.6 + jaw, hurt ? FLASH : TONGUE)
    b.line(0.4, mouth - open * 0.1, 0.6, mouth - open * 0.8, 0.25, 0.2, hurt ? FLASH : MAW, 0.2)
    for (const s of [-1, 1]) {
      b.poly([[s * 0.2, mouth - open + 0.3], [s * 1.7, mouth - open + 0.5], [s * 0.9, mouth - open + 3.4 + jaw]], TOOTH, 0.2)
      for (const [x, tall] of [[3, 1.5], [4.2, 1.1]]) {
        b.poly([[s * (x - 0.7), mouth - open * 0.62], [s * (x + 0.7), mouth - open * 0.5], [s * x, mouth - open * 0.5 + tall * (0.6 + jaw)]], { ...TOOTH, edge: undefined }, 0.15)
      }
    }
    // Nitki śliny.
    for (const [x, long] of [[-3.6, 0.9], [3.1, 1.15], [-1, 0.6]]) b.line(x, mouth + open * 0.7, x + Math.sin(time * 3 + x) * 0.3, mouth + open * 0.7 - long * open, 0.22, 0.1, EYE.pale, 0.2)
  }
  const teeth = 5 + jaw * 3.4
  for (const s of [-1, 1]) {
    b.poly([[s * 0.2, 15.6 + breath], [s * 2.5, 15.6 + breath], [s * 2.2, 15.6 - teeth + breath], [s * 0.5, 15 - teeth + breath]], TOOTH, 0.2)
    // Uniesione, warczące wargi.
    b.ellipse(s * 3.6, 17 + breath, 4, 2.7, soft(FACE, s > 0 ? 0.2 : 2.9, 0.3), 0.4)
    b.line(s * 2, 14.6 + breath, s * 6.4, 15.4 + jaw + breath, 0.7, 0.4, dark, 0.3)
  }
  // Grzbiet nosa ze zmarszczkami.
  b.line(0, 28 + breath, 0, 20.4 + breath, 2.6, 3.3, soft(FACE, 1.57, 0.3), 0.4)
  for (const [y, wide] of [[25.4, 2.4], [23.8, 2.8], [22.2, 2.6]]) {
    for (const s of [-1, 1]) b.line(0, y + breath, s * wide, y + 1.2 + breath, 0.3, 0.2, dark, 0.2)
  }
  b.poly([[-2.7, 20.8 + breath], [2.7, 20.8 + breath], [1.3, 18.2 + breath], [-1.3, 18.2 + breath]], skin, 0.3)
  for (const s of [-1, 1]) b.ellipse(s * 1.3, 19.6 + breath, 0.62, 0.5, dark, 0.1)

  // Wąsy.
  for (const s of [-1, 1]) {
    for (const dy of [2, 0, -2]) {
      b.line(s * 5.6, 17.2 + breath, s * 13, 17.6 + dy + breath, 0.2, 0.17, EYE.pale, 0.2)
      b.line(s * 13, 17.6 + dy + breath, s * 20, 15.6 + dy * 2 + breath + whip * 0.4, 0.17, 0.08, EYE.pale, 0.2)
    }
  }

  // Wąskie, wściekłe oczy świecą nawet w ciemności. Brwi schodzą się nad nosem.
  if (dead) {
    for (const s of [-1, 1]) {
      b.ellipse(s * 6.9, 25.9, 4, 3, { ramp: [C.black] }, 0.5)
      for (const way of [-1, 1]) b.line(s * 6.9 - 2, 25.9 - way * 1.7, s * 6.9 + 2, 25.9 + way * 1.7, 0.6, 0.6, BONE, 0.2)
    }
  } else drawRatGaze(b, breath, true)
  for (const s of [-1, 1]) {
    b.poly([[s * 12.6, 32 + breath], [s * 12, 29.6 + breath], [s * 2.2, 24.8 + breath], [s * 1.6, 28.4 + breath]], soft(FUR, s > 0 ? 0.45 : 2.7), 0.4, 0.05)
  }

  // Przednie łapy; prawa może się unieść i zadać cios.
  const raised = swipe < 0.5 ? swipe * 2 : 1 - (swipe - 0.5) * 2
  for (const s of [-1, 1]) {
    const up = s > 0 && swipe > 0 ? Math.min(1, raised * 1.4) : 0
    const across = s > 0 && swipe > 0.5 ? (swipe - 0.5) * 2 : 0
    const x = mix(s * 13, 23, up) - across * 30
    const y = mix(2.6, 38, up) - across * 6 * (1 - up)
    const elbowX = mix(s * 14.5, x, 0.55)
    const elbowY = mix(8, y, 0.6) + up * 1.5
    b.line(s * 14, 13, elbowX, elbowY, 4.2, 2.9, hair(FUR, 1.57), 0.7)
    b.line(elbowX, elbowY, x, y, 2.7, 1.9, hair(FUR, 1.57), 0.6)
    b.ellipse(x, y, 4.4, 2.4 + up * 1.3, skin)
    // Długie, chude palce zakończone hakami pazurów.
    for (const c of [-3.8, -1.3, 1.3, 3.8]) {
      const down = up > 0.3 ? 1 : -1
      b.line(x + c * 0.8, y + down, x + c * 1.35, y + down * 3.2, 0.85, 0.7, skin)
      b.line(x + c * 1.35, y + down * 3, x + c * 1.7 - across, y + down * (5.4 + up * 2.8), 0.75, 0.1, TOOTH, 0.2)
    }
  }
}

function drawRatGaze(b: Brush, breath: number, sockets: boolean): void {
  for (const s of [-1, 1]) {
    if (sockets) b.ellipse(s * 6.9, 25.9 + breath, 4, 3, { ramp: [C.black] }, 0.5)
    b.ellipse(s * 6.8, 25.9 + breath, 3, 2.1, EYE.red, 0.4)
    b.ellipse(s * 6.4, 25.9 + breath, 1.7, 1.5, EYE.ember, 0.3)
    b.ellipse(s * 6.2, 25.9 + breath, 0.5, 1.6, { ramp: [C.black] }, 0.1)
    b.ellipse(s * 6.8 + 1, 26.7 + breath, 0.4, 0.35, EYE.pale, 0.1)
  }
}

/** Same oczy – widać je, gdy szczur czai się w ciemności. */
export function drawRatEyes(buffer: Surface, options: BrushOptions): void {
  drawRatGaze(new Brush(buffer, options), 0, false)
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

export const FIGURE_HEIGHT = 46

/** Drugi gracz: postać w kapturze, ze świecą w ręce. */
export function drawAdventurer(buffer: Surface, options: BrushOptions, look: PlayerLook, time: number, candle: boolean): void {
  const b = new Brush(buffer, options)
  const cloth = clothOf(look, 1.57)
  for (const s of [-1, 1]) b.ellipse(s * 4.6, 1.2, 3.8, 2, LEATHER)
  b.poly([[-11.5, 1], [11.5, 1], [7.6, 27], [-7.6, 27]], cloth)
  drawFolds(b, look, [[-9, 1.5, -5.6, 14, 1], [-4.6, 1.5, -2.8, 13, 0.9], [4.8, 1.5, 3, 13, 0.9], [9.2, 1.5, 6, 14, 1], [-3, 23, -4, 17.5, 0.6], [3.4, 23, 4, 17.5, 0.6]])
  b.line(0.4, 2, 0, 25, 0.5, 0.3, { ramp: [look.cloth[0]] }, 0.3)
  b.rect(-8.6, 14.6, 8.6, 17, LEATHER)
  b.rect(-1.5, 14.2, 1.5, 17.4, GOLD)
  // Pelerynka i kaptur, a w nim tylko błysk oczu.
  b.ellipse(0, 25, 10, 5, cloth)
  b.ellipse(0, 34, 8.4, 9.8, cloth)
  b.line(-1, 43, 2.5, 45.5, 2.4, 0.8, cloth)
  b.ellipse(0.6, 32.8, 5.4, 6.6, PIT)
  for (const x of [-1.6, 2.8]) b.ellipse(x, 33.6, 0.9, 0.75, EYE.pale, 0.1)
  b.line(-8, 23, -11, 13, 2.8, 2.6, cloth)
  b.ellipse(-11.2, 11.4, 1.9, 2, SKIN)
  b.line(7, 23, 12.4, 18.6, 2.8, 2.8, cloth)
  b.line(12.6, 17, 12.6, 25.4, 1.4, 1.4, WAX)
  b.ellipse(12.4, 18.4, 2.2, 1.8, SKIN)
  if (candle) drawFlame(buffer, options, 12.6, 26, 3.2, time, 90)
}

/** Gracz, który stracił życie i leży na ziemi. */
export function drawFallen(buffer: Surface, options: BrushOptions, look: PlayerLook): void {
  const b = new Brush(buffer, options)
  const cloth: Ink = { ramp: look.cloth, edge: C.black, streak: { turn: 0.1, wide: 1.4, long: 14, depth: 0.4 } }
  b.ellipse(20, 2.4, 3.4, 2.2, LEATHER)
  b.ellipse(4, 4.6, 18, 5.2, cloth)
  b.line(-6, 2.6, -12, 1.4, 2.2, 1.8, cloth)
  b.ellipse(-16, 5, 7.6, 6.2, cloth)
  b.ellipse(-18, 4.6, 4.4, 4.2, PIT)
  for (const s of [-1, 1]) b.line(-20, 4.5 + s, -17.6, 4.5 - s, 0.4, 0.4, EYE.pale, 0.1)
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

/** Dłoń ze świecą na pierwszym planie. Rękaw ma kolor aktywnego gracza. */
export function drawCandleHand(buffer: PixelBuffer, options: BrushOptions, look: PlayerLook, time: number, pose: CandlePose, stamp: Stamp): void {
  const { x, y, scale } = options
  const level = Math.round(pose.light * 14)
  stamp.draw(
    buffer,
    x,
    y,
    `${look.name}|${scale.toFixed(3)}|${level}`,
    { left: 9 * scale, right: 46 * scale, up: 45 * scale, down: 26 * scale },
    (target, ox, oy) => paintCandleHand(new Brush(target, { ...options, x: ox, y: oy, light: level / 14, sun: [-0.42, 0.66, 0.62] }), look),
  )
  const wick = { ...options, x: Math.round(x), y: Math.round(y) }
  drawFlame(buffer, wick, 0.2, 40.4, 6.4 * pose.flame, time, 7, pose.bend)
}

function paintCandleHand(b: Brush, look: PlayerLook): void {
  const cloth = clothOf(look, 2.1)
  // Rękaw z mankietem i nadgarstek.
  b.poly([[4, -26], [46, -26], [24.5, 9], [3, 5]], cloth)
  drawFolds(b, look, [[8, 3, 15, -22, 1.4], [16, 5, 28, -20, 1.5], [22, 6, 38, -18, 1.3]])
  b.ellipse(12.5, 11, 8.6, 6.4, SKIN)
  b.poly([[1.6, 2.6], [23.6, 7.4], [22.8, 13], [0.8, 8.6]], { ...cloth, streak: undefined }, 0.4, 0.14)
  for (let i = 0; i < 7; i++) b.ellipse(3.6 + i * 2.9, 4.6 + i * 0.64, 0.4, 0.4, { ramp: [look.cloth[8]] }, 0.1)
  b.ellipse(9.4, 15.6, 9.2, 7.6, SKIN)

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
    b.line(10.5, y - 1.3, 2.4, y + 0.4, 2.7, 2.5, SKIN)
    b.line(2.4, y + 0.4, -4.5, y - 0.2, 2.5, 2.1, SKIN)
    b.line(-3, y + 0.9, 1.6, y + 1.4, 0.45, 0.3, { ...NAIL, edge: undefined }, 0.4)
    b.line(3, y + 1.9, 3.3, y - 0.6, 0.16, 0.12, { ramp: tones(2, '#8f563b', '#8f563b') }, 0.2)
  }
  // Kciuk z paznokciem.
  b.line(14, 17, 8.6, 23.4, 3.4, 2.9, SKIN)
  b.line(8.6, 23.4, 3.8, 27, 2.9, 2.3, SKIN)
  b.ellipse(3.9, 27.5, 1.6, 1.15, NAIL)
}

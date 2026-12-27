import { C, type PlayerLook } from './palette.ts'
import { Brush, hash2, wave, type BrushOptions, type PixelBuffer } from './spray.ts'

// Każdy rysunek ma punkt (0, 0) na środku podstawy, a oś y idzie w górę.

/** Płomień: żółty z pomarańczowymi drobinami, jak na obrazku wzorcowym. */
function flame(brush: Brush, x: number, y: number, size: number, time: number, seed: number): void {
  const lean = (wave(time * 5, seed) - 0.5) * size * 0.5
  const tall = size * (1.15 + wave(time * 7, seed + 1) * 0.5)
  brush.ellipse(x, y + size * 0.45, size * 0.62, size * 0.6, { fill: C.yellow, speck: C.orange, specks: 0.3, edge: C.orange })
  brush.line(x, y + size * 0.5, x + lean, y + tall, size * 0.42, size * 0.1, { fill: C.yellow, speck: C.orange, specks: 0.22 })
}

export function drawTorch(buffer: PixelBuffer, options: BrushOptions, time: number, seed: number): void {
  const boil = Math.floor(time * 7)
  const holder = new Brush(buffer, options)
  holder.poly(
    [
      [-4, 6.5],
      [4, 6.5],
      [1.4, 0],
      [-1.4, 0],
    ],
    { fill: C.grey, speck: C.greyDark, specks: 0.18 },
    0.9,
  )
  flame(new Brush(buffer, { ...options, light: 1, seed: options.seed + boil * 17 }), 0, 6.5, 3.7, time, seed)
}

/** Kamień o promieniu 1 jednostki. */
export function drawStone(buffer: PixelBuffer, options: BrushOptions, seed: number): void {
  const tone = hash2(seed, 1)
  new Brush(buffer, { ...options, seed }).ellipse(
    0,
    0,
    0.95 + tone * 0.3,
    0.75 + tone * 0.2,
    { fill: tone < 0.5 ? C.greyDark : C.greyMid, speck: C.moss, edge: C.grey, specks: 0.3 },
    0.9,
  )
}

export interface RatPose {
  /** 0 – pysk zamknięty, 1 – szeroko otwarty. */
  jaw: number
  /** Czas w sekundach, porusza ogonem i oddechem. */
  time: number
  /** Trafiony szczur błyska na jasno. */
  hurt: boolean
}

export const RAT_WIDTH = 64

export function drawRat(buffer: PixelBuffer, options: BrushOptions, pose: RatPose): void {
  const { jaw, time, hurt } = pose
  const b = new Brush(buffer, options)
  const breath = Math.sin(time * 5) * 0.6
  const fur = hurt
    ? { fill: C.pale, speck: C.white, edge: C.white, specks: 0.4 }
    : { fill: C.greyDark, speck: C.moss, edge: C.grey, specks: 0.34 }
  const face = hurt
    ? { fill: C.white, speck: C.pale, edge: C.white, specks: 0.4 }
    : { fill: C.greyMid, speck: C.greyDark, edge: C.grey, specks: 0.3 }
  const skin = { fill: C.pink, speck: C.rose, edge: C.rose, specks: 0.25 }

  // Ogon – wygina się jak bicz.
  const whip = Math.sin(time * 4)
  const tail: [number, number][] = [
    [17, 7],
    [27, 6 + whip],
    [33, 13 + whip * 2],
    [31 + whip * 2, 23],
    [35 + whip * 4, 32],
  ]
  for (let i = 0; i < tail.length - 1; i++) {
    const thick = 1.9 - i * 0.35
    b.line(tail[i][0], tail[i][1], tail[i + 1][0], tail[i + 1][1], thick, thick - 0.35, skin)
  }

  // Grzbiet, zad i uszy.
  b.ellipse(3, 20 + breath, 21, 17 + breath, fur, 1.1)
  b.ellipse(17, 10, 9, 9, fur, 0.9)
  b.ellipse(-15, 10, 8, 9, fur, 0.9)
  for (const s of [-1, 1]) {
    b.ellipse(s * 13, 36 + breath, 7, 7.5, face, 0.8)
    b.ellipse(s * 13, 35.5 + breath, 4, 4.6, skin, 0.6)
  }

  // Głowa.
  b.ellipse(0, 23 + breath, 14.5, 12.5, face, 0.9)

  // Pysk: rozwarta paszcza z siekaczami.
  const open = 1.6 + jaw * 6.2
  b.ellipse(0, 13 - open * 0.35 + breath, 6.6 + jaw, open, { fill: C.black, speck: C.red, edge: C.brownDark, specks: 0.16 }, 0.5)
  if (jaw > 0.25) b.ellipse(0, 11 - open * 0.75 + breath, 3.4, 1.8, { fill: C.rose, speck: C.red }, 0.4)
  b.ellipse(-4, 17.4 + breath, 5, 3.6, face, 0.6)
  b.ellipse(4, 17.4 + breath, 5, 3.6, face, 0.6)
  const teeth = 3.2 + jaw * 2.6
  b.rect(-3, 14.6 - teeth + breath, -0.35, 14.8 + breath, { fill: C.white, speck: C.pale }, 0.35)
  b.rect(0.35, 14.6 - teeth + breath, 3, 14.8 + breath, { fill: C.white, speck: C.pale }, 0.35)
  b.ellipse(0, 20.4 + breath, 2.7, 2, skin, 0.4)

  // Wąsy.
  for (const s of [-1, 1]) {
    for (const dy of [2.5, 0, -2.5]) {
      b.line(s * 7, 17.5 + breath, s * 19, 18 + dy * 1.6 + breath, 0.42, 0.3, { fill: C.steel, speck: C.greyDark, specks: 0.4 }, 0.6)
    }
  }

  // Wściekłe oczy: świecą nawet w ciemności.
  for (const s of [-1, 1]) {
    b.ellipse(s * 7, 26.5 + breath, 3.4, 2.9, { fill: C.red, edge: C.brownDark, speck: C.orange, specks: 0.2 }, 0.4)
    b.ellipse(s * 6.4, 26.6 + breath, 1.3, 1.3, { fill: C.yellow }, 0.3)
    b.line(s * 11.5, 32 + breath, s * 3, 28.4 + breath, 1.1, 1.1, { fill: C.moss, speck: C.black }, 0.4)
  }

  // Przednie łapy z pazurami.
  for (const s of [-1, 1]) {
    b.line(s * 14, 10, s * 13, 3, 3.4, 3, face, 0.7)
    b.ellipse(s * 13, 2.4, 5.4, 2.8, skin, 0.5)
    for (const c of [-3.4, 0, 3.4]) b.line(s * 13 + c, 2, s * 13 + c * 1.25, -1.4, 0.8, 0.45, { fill: C.white, speck: C.pale }, 0.3)
  }
}

/** Same oczy – widać je, gdy szczur czai się w ciemności. */
export function drawRatEyes(buffer: PixelBuffer, options: BrushOptions): void {
  const b = new Brush(buffer, options)
  for (const s of [-1, 1]) {
    b.ellipse(s * 7, 26.5, 3.2, 2.6, { fill: C.red, speck: C.orange, specks: 0.25 }, 0.5)
    b.ellipse(s * 6.4, 26.6, 1.2, 1.2, { fill: C.yellow }, 0.3)
  }
}

export const CHEST_WIDTH = 44

/** Skrzynia; `open` od 0 (zamknięta) do 1 (wieko uniesione). */
export function drawChest(buffer: PixelBuffer, options: BrushOptions, open: number, time: number): void {
  const b = new Brush(buffer, options)
  const wood = { fill: C.brownLight, speck: C.brown, edge: C.brown, specks: 0.32 }
  const band = { fill: C.grey, speck: C.greyDark, edge: C.greyMid, specks: 0.2 }
  const lift = open * 13

  if (open > 0.05) {
    // Wnętrze i blask złota.
    const glow = new Brush(buffer, { ...options, light: 1, seed: options.seed + Math.floor(time * 8) })
    b.poly([[-19, 14], [19, 14], [21, 17 + lift], [-21, 17 + lift]], { fill: C.black, speck: C.brownDark, specks: 0.3 })
    glow.ellipse(0, 15, 16, 4.5, { fill: C.yellow, speck: C.orange, edge: C.gold, specks: 0.35 }, 1)
    glow.ellipse(-7, 17, 5, 3.4, { fill: C.yellow, speck: C.white, edge: C.orange, specks: 0.2 })
    glow.ellipse(8, 17, 5.5, 3, { fill: C.yellow, speck: C.gold, edge: C.orange, specks: 0.3 })
  }
  // Wieko: przy otwieraniu odchyla się do tyłu.
  const lidTop = 26 + lift * 0.9
  const lidBottom = 15 + lift
  b.poly([[-21, lidBottom], [21, lidBottom], [20, lidTop - 4], [15, lidTop], [-15, lidTop], [-20, lidTop - 4]], wood, 0.8)
  for (const x of [-13, 13]) b.rect(x - 1.7, lidBottom, x + 1.7, lidTop - 0.6, band)
  b.rect(-21, lidBottom - 0.6, 21, lidBottom + 1.4, band)
  // Skrzynia.
  b.rect(-20, 0, 20, 14, wood, 0.8)
  b.line(-19, 7, 19, 7, 0.45, 0.45, { fill: C.brownDark, speck: C.brown, specks: 0.4 })
  for (const x of [-13, 13]) b.rect(x - 1.7, 0, x + 1.7, 14, band)
  b.rect(-20, 12.4, 20, 14.2, band)
  // Zamek.
  if (open < 0.05) {
    b.rect(-3.6, 8.5, 3.6, 16.5, { fill: C.yellow, speck: C.orange, edge: C.gold, specks: 0.2 }, 0.4)
    b.ellipse(0, 13.2, 1.2, 1.2, { fill: C.black }, 0.2)
    b.rect(-0.55, 10.2, 0.55, 13, { fill: C.black }, 0.1)
  }
}

export const KEY_WIDTH = 20

/** Klucz leżący poziomo; `tilt` obraca go podczas lotu. */
export function drawKey(buffer: PixelBuffer, options: BrushOptions, tilt = 0): void {
  const b = new Brush(buffer, options)
  const gold = { fill: C.yellow, speck: C.orange, edge: C.gold, specks: 0.22 }
  const cos = Math.cos(tilt)
  const sin = Math.sin(tilt)
  const at = (x: number, y: number): [number, number] => [x * cos - y * sin, 4 + x * sin + y * cos]
  const bar = (x1: number, y1: number, x2: number, y2: number, r: number) => {
    const [ax, ay] = at(x1, y1)
    const [bx, by] = at(x2, y2)
    b.line(ax, ay, bx, by, r, r, gold, 0.4)
  }
  bar(-3, 0, 9.4, 0, 1)
  bar(9, 0, 9, -3.6, 0.95)
  bar(5.6, 0, 5.6, -2.8, 0.95)
  const [hx, hy] = at(-6, 0)
  b.ellipse(hx, hy, 4.2, 4.2, gold, 0.4)
  b.ellipse(hx, hy, 1.8, 1.8, { fill: C.black }, 0.2)
}

export const FIGURE_HEIGHT = 46

/** Drugi gracz: postać w kapturze, ze świecą w ręce. */
export function drawAdventurer(buffer: PixelBuffer, options: BrushOptions, look: PlayerLook, time: number): void {
  const b = new Brush(buffer, options)
  const cloak = { fill: look.main, speck: look.dark, edge: look.light, specks: 0.36 }
  b.poly([[-11, 0], [11, 0], [7.5, 27], [-7.5, 27]], cloak, 1)
  b.line(0, 1, 0, 25, 0.7, 0.4, { fill: look.dark })
  b.ellipse(0, 34, 8, 9.5, cloak, 0.8)
  b.ellipse(0.6, 33, 5, 6.2, { fill: C.black, speck: look.dark, specks: 0.12 }, 0.5)
  b.ellipse(-1.4, 34, 0.8, 0.9, { fill: C.white }, 0.1)
  b.ellipse(2.8, 34, 0.8, 0.9, { fill: C.white }, 0.1)
  b.line(6, 21, 12, 19, 2.6, 2.2, cloak, 0.6)
  b.rect(11, 18, 14, 25, { fill: C.pale, speck: C.white })
  flame(new Brush(buffer, { ...options, light: 1, seed: options.seed + Math.floor(time * 7) * 13 }), 12.5, 25, 2.8, time, 90)
}

/** Gracz, który stracił życie i leży na ziemi. */
export function drawFallen(buffer: PixelBuffer, options: BrushOptions, look: PlayerLook): void {
  const b = new Brush(buffer, options)
  const cloak = { fill: look.main, speck: look.dark, edge: look.light, specks: 0.36 }
  b.ellipse(4, 4.5, 18, 5, cloak, 0.9)
  b.ellipse(-16, 5, 7.5, 6.2, cloak, 0.8)
  b.ellipse(-18, 4.6, 4, 4, { fill: C.black, speck: look.dark, specks: 0.12 }, 0.5)
  b.line(-20, 5.6, -17.6, 3.4, 0.5, 0.5, { fill: C.white }, 0.1)
  b.line(-20, 3.4, -17.6, 5.6, 0.5, 0.5, { fill: C.white }, 0.1)
}

/** Dłoń ze świecą na pierwszym planie. Rękaw ma kolor aktywnego gracza. */
export function drawCandleHand(buffer: PixelBuffer, options: BrushOptions, look: PlayerLook, time: number): void {
  const b = new Brush(buffer, options)
  const skin = { fill: C.tan, speck: C.skin, edge: C.brownLight, specks: 0.3 }
  const wax = { fill: C.skin, speck: C.white, edge: C.tan, specks: 0.42 }

  // Rękaw i nadgarstek.
  b.poly([[4, -16], [34, -16], [22, 9], [3, 5]], { fill: look.main, speck: look.dark, edge: look.light, specks: 0.36 }, 1)
  b.poly([[2, 3.5], [22, 7.5], [21, 12], [1, 8.6]], { fill: look.light, speck: look.main, edge: look.dark, specks: 0.3 }, 0.6)
  b.ellipse(8, 14, 9.5, 7.5, skin, 0.8)

  // Świeca z zaciekami wosku.
  b.rect(-4, 12, 4, 39, wax, 0.6)
  b.rect(1.8, 12, 4, 38, { fill: C.tan, speck: C.skin, specks: 0.3 }, 0.6)
  b.ellipse(-3.9, 32, 1.3, 5, wax, 0.4)
  b.ellipse(3.2, 34.5, 1.5, 3.4, wax, 0.4)
  b.ellipse(0, 39, 4, 1.5, { fill: C.yellow, speck: C.white, edge: C.tan, specks: 0.3 }, 0.4)
  b.rect(-0.5, 39, 0.6, 42.4, { fill: C.brownDark }, 0.2)

  // Palce zaciśnięte na świecy.
  for (let i = 0; i < 4; i++) {
    const y = 21.5 - i * 4.3
    b.line(8, y - 0.6, -4.6, y, 2.4, 2.1, skin, 0.5)
    b.line(-3, y - 2.4, 6, y - 2.9, 0.4, 0.4, { fill: C.brown, speck: C.brownLight, specks: 0.3 }, 0.3)
  }
  b.line(12, 17, 4.2, 25.4, 2.9, 2.3, skin, 0.5)

  const fire = new Brush(buffer, { ...options, seed: options.seed + Math.floor(time * 8) * 19 })
  flame(fire, 0, 40.5, 6.6, time, 7)
  fire.ellipse(0, 43.6, 2.1, 2.8, { fill: C.white, speck: C.yellow, specks: 0.3 }, 0.4)
}

/** Rozprysk drobin: `t` od 0 do 1 to przebieg efektu. */
export function drawBurst(
  buffer: PixelBuffer,
  x: number,
  y: number,
  t: number,
  seed: number,
  options: { count: number; reach: number; fall: number; colors: readonly number[] },
): void {
  if (t <= 0 || t >= 1) return
  for (let i = 0; i < options.count; i++) {
    const life = 0.5 + hash2(i, seed + 3) * 0.5
    if (t > life) continue
    const angle = hash2(i, seed) * Math.PI * 2
    const speed = (0.25 + hash2(i, seed + 1) * 0.75) * options.reach
    const out = 1 - (1 - t) ** 2
    const px = x + Math.cos(angle) * speed * out
    const py = y - Math.sin(angle) * speed * out * 0.8 + options.fall * t * t
    buffer.set(Math.round(px), Math.round(py), options.colors[i % options.colors.length])
  }
}

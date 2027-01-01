import { EYE } from './inks.ts'
import { C, sheer, tones, type Color, type PlayerLook } from './palette.ts'
import { Brush, hash2, type BrushOptions, type Ink, type Surface } from './spray.ts'

// Krótkie zjawiska: rozbryzgi, iskry, dym ze zgaszonej świecy i pył niesiony wiatrem.

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))

/** Drobina o średnicy `size` pikseli; większe są okrągłe, a nie kwadratowe. */
function dot(buffer: Surface, x: number, y: number, size: number, color: Color): void {
  const side = Math.max(1, Math.round(size))
  const left = Math.round(x - side / 2)
  const top = Math.round(y - side / 2)
  const middle = (side - 1) / 2
  const limit = side < 3 ? Infinity : (side / 2) ** 2
  for (let dy = 0; dy < side; dy++) {
    for (let dx = 0; dx < side; dx++) {
      if ((dx - middle) ** 2 + (dy - middle) ** 2 < limit) buffer.set(left + dx, top + dy, color)
    }
  }
}

/** Znacznik nad głową gracza: grot w jego kolorze, skierowany w dół. Z bliska zostaje na ekranie, pod górną krawędzią. */
export function drawTag(view: Surface, { x, y, scale, visible }: BrushOptions, { light, main }: PlayerLook): void {
  const half = Math.max(2, Math.min(6, Math.round(5 * scale)))
  const [left, top] = [Math.round(x), Math.max(3, Math.round(y) - half)]
  for (let row = -1; row <= half + 1; row++) {
    const wide = half - Math.max(0, row)
    for (let dx = -wide - 1; dx <= wide + 1; dx++) {
      if (visible && !visible(left + dx, top + row)) continue
      const edge = row < 0 || Math.abs(dx) > wide || row > half
      view.set(left + dx, top + row, edge ? C.black : row < half / 2 ? light : main)
    }
  }
}

interface Burst {
  count: number
  /** Zasięg rozprysku i opadanie, w pikselach. */
  reach: number
  fall: number
  colors: readonly Color[]
  /** Największa cząstka w pikselach. */
  size: number
}

/** Cząstki wylatujące z jednego punktu; `t` od 0 do 1. */
export function drawBurst(buffer: Surface, x: number, y: number, t: number, seed: number, { count, reach, fall, colors, size }: Burst): void {
  if (t <= 0 || t >= 1) return
  const out = 1 - (1 - t) ** 2.4
  for (let i = 0; i < count; i++) {
    const life = 0.45 + hash2(i, seed + 3) * 0.55
    if (t > life) continue
    const angle = hash2(i, seed) * Math.PI * 2
    const speed = (0.15 + hash2(i, seed + 1) * 0.85) * reach * out
    dot(
      buffer,
      x + Math.cos(angle) * speed,
      y + Math.sin(angle) * speed * 0.75 + fall * t * t,
      size * (0.35 + hash2(i, seed + 2) * 0.65) * (1 - (t / life) * 0.7),
      colors[i % colors.length],
    )
  }
}

/** Błysk w kształcie gwiazdki. */
export function drawSparkle(buffer: Surface, x: number, y: number, size: number): void {
  const b = new Brush(buffer, { x, y, scale: size, seed: 3 })
  for (const [dx, dy] of [[1, 0], [0, 1]]) {
    b.line(0, 0, dx * 2.6, dy * 2.6, 0.42, 0.05, EYE.spark, 0.1)
    b.line(0, 0, -dx * 2.6, -dy * 2.6, 0.42, 0.05, EYE.spark, 0.1)
  }
  b.ellipse(0, 0, 0.6, 0.6, EYE.pale, 0.1)
}

/** Strużka dymu z knota; `thick` od 0 do 1, `wind` kładzie ją na bok. */
export function drawWick(buffer: Surface, x: number, y: number, scale: number, time: number, thick: number, wind: number): void {
  const b = new Brush(buffer, { x, y, scale, seed: 71 })
  for (let i = 0; i < 9; i++) {
    const cycle = time * 0.42 + i / 9
    const age = cycle - Math.floor(cycle)
    const bend = Math.sin(age * 7 + time * 1.1) * 3 * age + wind * age * 40
    const ink: Ink = { ramp: tones(4, '#4a4854', '#8c8a96', '#c6c4cc'), alpha: thick * (1 - age) * 0.4, grain: 0.8 }
    b.ellipse(bend, age * 34, 1 + age * 3.6, 1.4 + age * 3.2, ink, 1.2)
  }
  // Żarzący się koniec knota.
  b.ellipse(0, 0, 0.75, 0.9, { ...EYE.red, alpha: 0.4 + 0.6 * thick }, 0.2)
}

const GRIT = tones(4, '#77778a', '#a9a8b6', '#d6d6e0', '#ffffff')

/** Smugi pyłu pędzące przez ekran; `gale` od 0 do 1. */
export function drawGale(buffer: Surface & { width: number; height: number }, time: number, gale: number, scale: number): void {
  const { width, height } = buffer
  const count = Math.round(70 * gale)
  for (let i = 0; i < count; i++) {
    const speed = 0.9 + hash2(i, 81) * 1.3
    const cycle = time * speed + hash2(i, 82)
    const turn = Math.floor(cycle)
    const long = (10 + hash2(i, 83) * 42) * scale
    const head = (cycle - turn) * (width + long * 2) - long
    const base = hash2(turn * 13 + i, 84) * height
    const strength = (0.12 + hash2(i, 85) * 0.42) * gale
    const wide = hash2(i, 86) > 0.8 ? 2 : 1
    for (let step = 0; step < long; step++) {
      const x = Math.round(head - step)
      if (x < 0 || x >= width) continue
      const y = Math.round(base + Math.sin(x * 0.018 + i + time * 2) * 5 * scale)
      const color = sheer(GRIT[i % GRIT.length], strength * (1 - step / long))
      for (let w = 0; w < wide; w++) buffer.set(x, y + w, color)
    }
  }
}

/** Iskra (albo inna drobina) w punkcie, który sam unosi się w górę. */
export function drawEmber(buffer: Surface, x: number, y: number, size: number, age: number, colors: readonly Color[] = EMBERS): void {
  const color = age < 0.35 ? colors[2] : age < 0.7 ? colors[1] : colors[0]
  dot(buffer, x, y, size * (1 - age * 0.6), sheer(color, clamp01(1.3 - age)))
}

const EMBERS = tones(3, '#c2282d', '#ff7a2d', '#ffe27a')

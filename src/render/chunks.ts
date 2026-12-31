import { tones, type Color } from './palette.ts'
import { Brush, hash2, type Ink, type PixelBuffer } from './spray.ts'

// Bryły ziemi, które obrywają się razem ze skarpą na ekranie tytułowym.

const EARTH: Ink = { ramp: tones(6, '#140b12', '#2c1a1e', '#4a2d28', '#6e4836', '#946a48'), edge: 0xff08050a as Color, grain: 1.4 }
const TURF: Ink = { ramp: tones(5, '#0b130e', '#182818', '#2a431d', '#4b692f'), grain: 1.5 }

/** Kanciasta bryła o promieniu `r`, z kępą darni na wierzchu; `turn` to jej obrót w radianach. */
export function drawEarthChunk(front: PixelBuffer, x: number, y: number, r: number, turn: number, seed: number, light: number): void {
  const brush = new Brush(front, { x, y, scale: 1, seed, turn, light })
  const corners = 7
  const points = Array.from({ length: corners }, (_, i): [number, number] => {
    const angle = (i / corners) * Math.PI * 2
    const far = r * (0.78 + hash2(i, seed + 40) * 0.24)
    return [Math.cos(angle) * far, Math.sin(angle) * far * 0.82]
  })
  brush.poly(points, EARTH, 0.6)
  if (seed % 3 !== 0) brush.line(-r * 0.5, r * 0.46, r * 0.5, r * 0.5, r * 0.2, r * 0.16, TURF, 0.8)
}

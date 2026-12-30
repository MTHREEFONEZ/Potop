import { bitmap, drawCentered } from './bitmap.ts'
import { BONE, PIT } from './inks.ts'
import { C, tones } from './palette.ts'
import { Brush, hash2, type BrushOptions, type Ink, type PixelBuffer, type Surface } from './spray.ts'

// Niezwykłe miejsca: źródło uzdrowienia i to, co unosi się wokół niego i wokół teleportu.

const MARBLE: Ink = { ramp: tones(9, '#16141d', '#34323d', '#5c5a62', '#8b8888', '#c2bcae', '#ece4cc'), edge: C.black, grain: 1.2 }
const SLIME: Ink = { ramp: tones(5, '#1c2616', '#3f5a2a', '#6f9440'), grain: 1.6 }
const POOL: Ink = { ramp: tones(6, '#1d4d8f', '#3f83d6', '#7cb8f5', '#cfe9ff'), glows: true, grain: 1.2 }
const RIPPLE: Ink = { ramp: tones(3, '#b9dcff', '#ffffff'), glows: true, grain: 0.4 }
const HEART: Ink = { ramp: tones(5, '#7d1a2a', '#d9434d', '#ff9a8a'), glows: true, grain: 0.6 }

/** Drobiny nad wodą i wokół teleportu, od świeżych do gasnących. */
export const WATER_MOTES = tones(3, '#3f83d6', '#9fd0ff', '#ffffff')
export const RIFT_MOTES = tones(3, '#0f5c52', '#34bd98', '#e8fff0')

export const FOUNTAIN_WIDTH = 56
/** Wysokość lustra wody nad podłogą, w jednostkach rysunku. */
export const FOUNTAIN_WATER = 20

const fract = (v: number): number => v - Math.floor(v)

/** Kamienna misa z tryskającą wodą i wykutym sercem. */
export function drawFountain(buffer: Surface, options: BrushOptions, time: number): void {
  const b = new Brush(buffer, options)
  // Stopień, trzon i misa.
  b.ellipse(0, 2, 19, 3.8, MARBLE)
  b.poly([[-11, 2.5], [11, 2.5], [7.5, 11], [-7.5, 11]], MARBLE, 0.5, -0.12)
  b.poly([[-10, 9], [10, 9], [21, 13.5], [27, FOUNTAIN_WATER], [-27, FOUNTAIN_WATER], [-21, 13.5]], MARBLE, 0.5, -0.06)
  b.ellipse(-15, 13.4, 4.4, 1.6, SLIME, 1)
  b.ellipse(12, 4.4, 4, 1.3, SLIME, 1)
  // Serce na froncie misy.
  for (const s of [-1, 1]) b.ellipse(s * 1.9, 15.6, 2.3, 2.1, HEART, 0.2)
  b.poly([[-3.9, 15.2], [3.9, 15.2], [0, 10.6]], HEART, 0.2, 0.1)

  b.ellipse(0, FOUNTAIN_WATER + 0.4, 28, 6.6, MARBLE)
  b.ellipse(0, FOUNTAIN_WATER + 0.6, 24.6, 4.9, PIT)
  b.ellipse(0, FOUNTAIN_WATER + 0.2, 23.8, 4.4, POOL, 0.5)
  // Kręgi na wodzie rozchodzą się od środka.
  for (let i = 0; i < 2; i++) {
    const t = fract(time * 0.55 + i / 2)
    for (let j = 0; j < 14; j++) {
      const angle = (j / 14) * Math.PI * 2 + i
      if (hash2(j, i + Math.floor(time * 0.55 + i / 2)) < 0.35) continue
      const [x, y] = [Math.cos(angle) * (5 + t * 17), FOUNTAIN_WATER + 0.2 + Math.sin(angle) * (1 + t * 3)]
      b.line(x - 1.2, y, x + 1.2, y, 0.42 * (1 - t * 0.6), 0.42 * (1 - t * 0.6), RIPPLE, 0.1)
    }
  }
  // Kamienny dziób i struga, która rozpryskuje się na wszystkie strony.
  b.poly([[-3.2, FOUNTAIN_WATER - 0.6], [3.2, FOUNTAIN_WATER - 0.6], [2, FOUNTAIN_WATER + 7], [-2, FOUNTAIN_WATER + 7]], BONE, 0.4)
  b.line(0, FOUNTAIN_WATER + 7, Math.sin(time * 7) * 0.3, FOUNTAIN_WATER + 12.5, 1.5, 0.9, POOL, 0.5)
  for (let i = 0; i < 26; i++) {
    const cycle = time * 1.15 + hash2(i, 61)
    const t = fract(cycle)
    const way = hash2(i + Math.floor(cycle) * 9, 62) * Math.PI * 2
    const reach = 5 + hash2(i, 63) * 10
    const y = FOUNTAIN_WATER + 12.5 + t * 7 - t * t * 19.5 + Math.sin(way) * t * 3
    const size = 0.85 - t * 0.3
    b.ellipse(Math.cos(way) * reach * t, y, size, size * 1.25, i % 3 ? POOL : RIPPLE, 0.1)
  }
}

const HEARTS = [
  bitmap('.PP.RR.', 'PPRRRRr', 'PRRRRRr', '.RRRRr.', '..RRr..', '...r...'),
  bitmap('P.R', 'RRR', '.r.'),
]

/** Serca unoszące się przed oczami uzdrawianego gracza; `t` od 0 do 1. */
export function drawHearts(front: PixelBuffer, t: number): void {
  const { width, height } = front
  for (let i = 0; i < 18; i++) {
    const age = (t - hash2(i, 73) * 0.45) / 0.55
    if (age <= 0 || age >= 1 || (age > 0.8 && hash2(i, Math.floor(age * 60)) < 0.5)) continue
    const side = hash2(i, 71) - 0.5
    const x = width * (0.5 + side * 0.62) + Math.sin(age * 6 + i) * height * 0.02
    const y = height * (0.86 - age * (0.34 + hash2(i, 72) * 0.3))
    drawCentered(front, HEARTS[i % 3 ? 0 : 1], x, y)
  }
}

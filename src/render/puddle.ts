import { pack, tones, dim, type Color } from './palette.ts'
import type { Eye } from './raycast.ts'
import { hash2 } from './spray.ts'
import type { View } from './view.ts'

// Kałuża utopca: piksel po pikselu na podłodze, z mulistym brzegiem, rzęsą i kręgami, które rozchodzą się od pływaka.

/** Promień kałuży w płytkach. */
export const PUDDLE = 0.33
const MUD = tones(3, '#14120f', '#2b241a')
const WATER = tones(7, '#061110', '#0b201d', '#12352e', '#1f5546')
const GLINT = ['#4f9a80', '#a6e0c4'].map(pack)
const SCUM = ['#3b6a2a', '#6f9c3a', '#26481f'].map(pack)
/** Krople, które lecą, gdy coś w niej chlapie. */
export const DROPS = ['#dff4ea', '#8cc4b0', '#3f7f6c', '#1f5546'].map(pack)

/** Gdzie w swojej kałuży jest utopiec, gdy nikogo nie ma, i w którą stronę płynie. */
export function swimOf(cell: { x: number; y: number }, time: number): { x: number; y: number; facing: number } {
  const turn = time * 0.55 + hash2(cell.x + 40, cell.y + 90) * 6.28
  const far = 0.13 + Math.sin(time * 0.37) * 0.04
  return { x: cell.x + Math.sin(turn) * far, y: cell.y - Math.cos(turn) * far, facing: turn + Math.PI / 2 }
}

/** Jak daleko od środka sięga brzeg w danym kierunku. */
const shore = (angle: number, seed: number): number => 0.84 + Math.sin(angle * 2 + seed) * 0.09 + Math.sin(angle * 3 + seed * 2.3) * 0.06 + Math.sin(angle * 7 + seed * 5) * 0.02

export function drawPuddle(view: View, eye: Eye, at: { x: number; y: number }, swimmer: { x: number; y: number; rough: number } | null, light: number, time: number): void {
  const seed = hash2(at.x + 17, at.y + 31) * 6.28
  const depth = (at.x - eye.x) * eye.fx + (at.y - eye.y) * eye.fy
  const rowOf = (z: number) => eye.horizon + (eye.focal * eye.h) / z
  const top = Math.max(0, Math.floor(rowOf(depth + PUDDLE)))
  const bottom = Math.min(view.height - 1, depth - PUDDLE < 0.06 ? view.height : Math.ceil(rowOf(depth - PUDDLE)))
  const level = Math.round(light * 12) / 12
  const inks = { mud: MUD.map((c) => dim(c, level)), water: WATER.map((c) => dim(c, level)), glint: GLINT.map((c) => dim(c, Math.max(0.35, level))), scum: SCUM.map((c) => dim(c, level)) }
  // Woda ma stałe ziarno wielkości dwóch pikseli, a kręgi płyną skokami jak cały rysunek.
  const beat = Math.floor(time * 8) / 8
  for (let row = top; row <= bottom; row++) {
    const z = (eye.focal * eye.h) / (row + 0.5 - eye.horizon)
    if (!(z > 0.05 && z < 4)) continue
    const middle = (at.x - eye.x) * -eye.fy + (at.y - eye.y) * eye.fx
    const from = Math.max(0, Math.floor(eye.center + ((middle - PUDDLE) * eye.focal) / z))
    const to = Math.min(view.width - 1, Math.ceil(eye.center + ((middle + PUDDLE) * eye.focal) / z))
    for (let column = from; column <= to; column++) {
      const side = ((column + 0.5 - eye.center) * z) / eye.focal
      const x = eye.x + eye.fx * z - eye.fy * side
      const y = eye.y + eye.fy * z + eye.fx * side
      const [dx, dy] = [x - at.x, y - at.y]
      const far = Math.hypot(dx, dy) / PUDDLE / shore(Math.atan2(dy, dx), seed)
      if (far > 1) continue
      const grain = hash2(column >> 1, row >> 1)
      if (far > 0.94 && grain < 0.45) continue
      if (!view.isOpen(column, row, z - 0.03)) continue
      let color: Color
      if (far > 0.86 + grain * 0.06) color = inks.mud[Math.floor(grain * 2.99)]
      else {
        // Im głębiej, tym ciemniej; na fali odbija się światło.
        const swell = Math.sin(x * 46 + beat * 2.1 + seed) * Math.sin(y * 39 - beat * 1.7)
        let wave = 0
        if (swimmer) {
          const away = Math.hypot(x - swimmer.x, y - swimmer.y)
          wave = Math.sin(away * 120 - beat * 9) * Math.max(0, 1 - away * 4.2) * (0.5 + swimmer.rough * 0.5)
        }
        const shine = 0.28 + far * 0.3 + swell * 0.12 + wave * 0.42 + (grain - 0.5) * 0.24
        color = inks.water[Math.max(0, Math.min(6, Math.floor(shine * 7)))]
        if (shine > 0.86) color = inks.glint[shine > 1 ? 1 : 0]
        // Rzęsa zbiera się przy brzegu, a pływak ją rozpycha.
        const [u, v] = [Math.floor(x * 46), Math.floor(y * 46)]
        const pad = hash2(u + 300, v + 700)
        if (pad < (far - 0.35) * 0.34 && wave < 0.2) color = inks.scum[Math.floor(hash2(u, v + 9) * 2.99)]
      }
      view.set(column, row, color)
    }
  }
}

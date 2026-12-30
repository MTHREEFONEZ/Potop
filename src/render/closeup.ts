import { FRINGE, Model, type Vec } from './model.ts'
import type { BrushOptions, Surface } from './spray.ts'

// Modele 3D na pierwszym planie: dłonie i to, co trzymają. Jednostka modelu ma na ekranie
// `scale` pikseli, a to, co jest bliżej oka, rośnie: przedramię przy krawędzi ekranu jest
// większe od dłoni, a sztych miecza ucieka w głąb. Osie: x w prawo, y w górę, z do widza.

/** Tyle jednostek rysunku ma ekran na wysokość. */
export const HAND_UNITS = 118
/** Tak daleko od oka są dłonie, w jednostkach rysunku: im mniej, tym silniejsza perspektywa. */
const ARM_LENGTH = 105
/** Bok jednostki w płytkach lochu; według niego model rozdziela kontury i linie. */
const UNIT = 0.004

const model = new Model()

/** Lepi i maluje model wokół punktu (`x`, `y`). Bez `screen` perspektywa biegnie prosto w ten punkt. */
export function drawCloseUp(target: Surface, { x, y, scale, light, solid, sun, visible }: BrushOptions, screen: { width: number; height: number } | null, build: (m: Model) => void): void {
  model.begin(0, scale)
  build(model)
  const center = screen ? screen.width / 2 : x
  const horizon = screen ? screen.height / 2 : y
  const lens = { x: 0, y: 0, h: 0, fx: 0, fy: -1, focal: ARM_LENGTH * scale, horizon, center }
  const placement = { x: ((x - center) / scale) * UNIT, y: -ARM_LENGTH * UNIT, h: ((horizon - y) / scale) * UNIT, facing: Math.PI, unit: UNIT }
  model.paint(target, lens, placement, { light, solid, sun, visible, fringe: FRINGE })
}

/** Gdzie na ekranie widać punkt modelu; współrzędne liczą się od środka dolnej krawędzi, w jednostkach rysunku. */
export function seenAt([x, y, z]: Vec): [number, number] {
  const near = ARM_LENGTH / Math.max(1, ARM_LENGTH - z)
  return [x * near, HAND_UNITS / 2 + (y - HAND_UNITS / 2) * near]
}

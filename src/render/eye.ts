import type { PlayerLook } from './palette.ts'
import { dye, dyeOf, flat, FRINGE, Model, SKETCH_FPS, type Lens, type Placement, type RenderOptions, type Vec } from './model.ts'
import type { Surface } from './spray.ts'

// Latające oko: tak gracz, który ma turę, widzi tego, kto go podgląda. Tęczówka ma kolor podglądającego.

/** Bok jednostki modelu w płytkach: gałka ma ok. 10 jednostek średnicy. */
export const EYE_UNIT = 0.0068

const WHITE = dye('#fff3e0', '#e2c9b4', '#94707a')
const LID = dye('#8a4a52', '#5a2a3a', '#2c1424')
const VEIN = flat('#c8424a')
const NERVE = dye('#d2606a', '#8c2c3c', '#4a1626')
const WING = dye('#7a4a5c', '#4a2a40', '#251426')
const BONE = dye('#c79aa0', '#8a5a68', '#4a2c3c')
const PUPIL = flat('#0a0510')
const GLINT = flat('#ffffff')

const SIDES = [-1, 1] as const
const model = new Model()

export function drawFlyingEye(target: Surface, lens: Lens, placement: Placement, look: PlayerLook, pitch: number, time: number, options: RenderOptions): void {
  const t = Math.floor(time * SKETCH_FPS * 2) / (SKETCH_FPS * 2)
  const depth = Math.max(0.05, (placement.x - lens.x) * lens.fx + (placement.y - lens.y) * lens.fy)
  model.begin(time, (lens.focal / depth) * placement.unit)
  const flap = Math.sin(t * 13)
  // Co kilka sekund mruga.
  const blink = t % 3.7 < 0.16 ? 1 : 0
  const iris = dyeOf([look.light, look.main, look.dark])
  model.within([0, 0, 0], [pitch, Math.sin(t * 0.9) * 0.08, Math.sin(t * 1.3) * 0.1], () => {
    model.ball([0, 0, 0], [5, 5, 5], WHITE, 10)
    const disc = (radius: number, z: number): Vec[] => Array.from({ length: 8 }, (_, i): Vec => [Math.sin(i * 0.785) * radius, Math.cos(i * 0.785) * radius, z])
    if (!blink) {
      model.patch(disc(2.9, 4.6), iris)
      model.patch(disc(1.4, 4.9), PUPIL)
      model.patch([[0.6, 1.8, 5.1], [1.8, 1.8, 5], [1.8, 0.8, 5], [0.6, 0.8, 5.1]], GLINT)
    }
    for (const [x, y] of [[-3.6, 1.8], [3.7, -1.4], [-2.8, -2.8]] as const) model.tube([[x, y, 2.9], [x * 1.12, y * 0.7, 1.2], [x * 1.16, y * 1.2, -0.6]], [0.28], VEIN, { sides: 3 })
    // Ciężka powieka i strzęp nerwu, który wlecze się z tyłu.
    model.within([0, 0, 0], [blink ? 0.75 : -0.45, 0, 0], () => model.loft([{ y: 1.2, rx: 5.4, rz: 5.4 }, { y: 3.8, rx: 4.3, rz: 4.3 }, { y: 5.6, rx: 1, rz: 1 }], 10, LID))
    for (const side of [-1, 0, 1]) {
      const drift = Math.sin(t * 4 + side * 1.7) * 1.5
      model.tube([[side * 0.9, -1, -4], [side * 1.8 + drift * 0.4, -3.4, -8], [side * 2.4 + drift, -8.6 - Math.abs(side) * -1.6, -10]], [1.1, 0.7, 0.2], NERVE, { sides: 4 })
    }
  })
  // Błoniaste skrzydła, za małe na taką gałkę, więc biją jak szalone.
  for (const side of SIDES) {
    const up = flap * 4.6
    const root: Vec = [side * 4.2, 1.6, -1.6]
    const wrist: Vec = [side * 9.6, 4.6 + up, -2.6]
    const tip: Vec = [side * 16, 2.4 + up * 1.7, -3.4]
    model.ribbon([root, wrist, tip], [[side * 4.4, -2, -2.4], [side * 9.4, -2.6 + up * 0.7, -4], tip], WING)
    model.tube([root, wrist, tip], [0.9, 0.7, 0.2], BONE, { sides: 4 })
    model.tube([wrist, [side * 9.4, -2.6 + up * 0.7, -4]], [0.45, 0.2], BONE, { sides: 3 })
  }
  model.paint(target, lens, placement, { fringe: FRINGE, ...options })
}

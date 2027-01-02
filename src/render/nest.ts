import { add, dye, flat, Model, type Dye, type Lens, type RenderOptions, type Vec } from './model.ts'
import { hash2, type Surface } from './spray.ts'

// Loch jest wielkim gniazdem: uwite z gałęzi gniazda z jajami, kupki siana i szkielety piskląt.

const TWIG = [dye('#a2774c', '#654429', '#2e1d16'), dye('#84613e', '#4d3423', '#241712'), dye('#c9a561', '#8a6a35', '#47331c')] as const
const STRAW = [dye('#f0d68a', '#bd9748', '#6a4f26'), dye('#d8b768', '#9a7838', '#54401f')] as const
const EGG = dye('#f0ead6', '#c2b8a0', '#6e6658')
const SPOT = flat('#57503f')
const YOLK = dye('#d9536a', '#8c1f36', '#3f0c1a')
const BONE = dye('#f2e8cc', '#b8a985', '#5d5140')
const HOLLOW = flat('#15101a')
const BEAK = dye('#b89a5c', '#7c6233', '#3a2b18')
const PLUME = dye('#4b5f7c', '#2a3449', '#131723')
const HOLE = flat('#0c080c')

export type NestKind = 'nest' | 'chick' | 'hay'
/** Bok jednostki modelu w płytkach lochu. */
export const NEST_UNIT = 0.0062

const TURN = Math.PI * 2
const polar = (angle: number, far: number, y: number): Vec => [Math.sin(angle) * far, y, Math.cos(angle) * far]

/** Patyk albo źdźbło: lekko wygięte w połowie. */
function stick(m: Model, from: Vec, to: Vec, thick: number, material: Dye, bow: number): void {
  m.tube([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + bow, (from[2] + to[2]) / 2], to], [thick, thick * 0.9, thick * 0.4], material, { sides: 3 })
}

/** Szkielet pisklęcia: za duża czaszka z dziobem, żebra i złożone skrzydełka. */
function chick(m: Model, seed: number): void {
  const luck = (salt: number) => hash2(seed, salt) - 0.5
  m.tube([[0, 2, -6], [0, 3.4, -1], [0, 3, 4], [luck(1) * 3, 2.6, 8]], [0.6, 0.8, 0.7, 0.6], BONE, { sides: 4 })
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) m.tube([[0, 3.4, -2 + i * 2], [side * 2.8, 3, -1.6 + i * 2], [side * 2.2, 0.6, -1 + i * 2]], [0.4, 0.45, 0.25], BONE, { sides: 3 })
    m.tube([[side * 1.4, 3, 3], [side * 6, 1.4, 0.5 + luck(2) * 3], [side * 4.4, 0.6, -5]], [0.55, 0.5, 0.25], BONE, { sides: 3 })
    m.tube([[side * 1, 2, -6], [side * 4, 0.8, -8], [side * 3, 0.5, -12]], [0.5, 0.45, 0.3], BONE, { sides: 3 })
  }
  m.within([luck(1) * 3, 3.2, 10.6], [0.2, luck(3) * 1.4, luck(4) * 0.9], () => {
    m.ball([0, 0.6, 0], [3, 2.8, 3.2], BONE, 7)
    for (const side of [-1, 1]) m.ball([side * 2, 0.9, 1.3], [1.2, 1.3, 1.2], HOLLOW, 6)
    m.tube([[0, 0.4, 2.4], [0, 0.1, 6.6]], [[1.5, 0.9], 0.15], BEAK, { sides: 4 })
    m.tube([[0, -1.2, 2], [0, -2, 5.6]], [[1.2, 0.5], 0.15], BEAK, { sides: 4 })
  })
}

function nest(m: Model, seed: number): void {
  const luck = (i: number, salt: number) => hash2(seed * 13 + i, salt)
  m.loft([{ y: 0, rx: 10, rz: 10 }, { y: 4, rx: 13, rz: 13 }, { y: 6.5, rx: 12, rz: 12 }], 9, TWIG[1], { capped: false })
  m.patch(Array.from({ length: 9 }, (_, i) => polar((i / 9) * TURN, 11, 4.6)), HOLE)
  for (let i = 0; i < 34; i++) {
    const angle = (i / 17) * TURN + luck(i, 1)
    const far = 11.5 + luck(i, 2) * 2.4
    const y = 0.8 + (i / 34) * 6.4
    const long = 0.5 + luck(i, 3) * 0.55
    stick(m, polar(angle - long, far, y + (luck(i, 4) - 0.5) * 3), polar(angle + long, far + luck(i, 5) * 4, y + (luck(i, 6) - 0.4) * 5), 0.62, i % 4 === 0 ? STRAW[0] : TWIG[i % 3], 0.6)
  }
  // Pojedyncze gałązki sterczą na boki.
  for (let i = 0; i < 7; i++) stick(m, polar(i * 0.9 + luck(i, 7), 11, 4), polar(i * 0.9 + luck(i, 7) * 1.4, 18 + luck(i, 8) * 4, 3 + luck(i, 9) * 7), 0.5, i % 2 ? STRAW[1] : TWIG[0], 0)
  const inside = hash2(seed, 10)
  if (inside < 0.34) {
    m.within([0, 4.4, -1], [0, hash2(seed, 11) * TURN, 0], () => chick(m, seed))
  } else {
    for (let i = 0; i < 2 + (seed % 2); i++) {
      const at = polar(i * 2.2 + seed, 4.4, 6.6)
      m.within(at, [luck(i, 12) * 0.8, 0, luck(i, 13) * 0.9 - 0.4], () => {
        if (i === 0 && inside > 0.7) {
          // Pęknięta skorupka: coś się już z niej wykluło.
          m.loft([{ y: -4, rx: 1.6, rz: 1.6 }, { y: -2, rx: 3.3, rz: 3.3 }, { y: 0.4, rx: 3.6, rz: 3.6, ragged: 1.6 }], 8, EGG, { capped: false })
          m.ball([0, -1, 0], [2.6, 1, 2.6], YOLK, 6)
          return
        }
        m.loft([{ y: -4, rx: 1.4, rz: 1.4 }, { y: -2, rx: 3.4, rz: 3.4 }, { y: 0.6, rx: 3.5, rz: 3.5 }, { y: 3, rx: 2.3, rz: 2.3 }, { y: 4.4, rx: 0.6, rz: 0.6 }], 8, EGG)
        for (let k = 0; k < 4; k++) m.ball([Math.sin(k * 2.1 + i) * 3.3, k - 1.4, Math.cos(k * 2.1 + i) * 3.3], [0.5, 0.6, 0.5], SPOT, 4)
      })
    }
  }
  for (let i = 0; i < 2; i++) {
    const a = luck(i, 14) * TURN
    m.ribbon([polar(a, 9, 7), polar(a, 13, 10), polar(a, 17, 10.5)], [polar(a + 0.22, 9, 7), polar(a + 0.2, 13, 9.6), polar(a + 0.02, 17, 10.4)], PLUME)
  }
}

function hay(m: Model, seed: number): void {
  m.loft([{ y: 0, rx: 11, rz: 9 }, { y: 2.4, rx: 8, rz: 6.6 }, { y: 4.4, rx: 3, rz: 2.6 }], 8, STRAW[1])
  for (let i = 0; i < 30; i++) {
    const luck = (salt: number) => hash2(seed * 7 + i, salt)
    const far = luck(1) * 9
    const a = i * 2.4
    const root = polar(a, far, 4.4 * (1 - far / 11))
    const tip = add(root, polar(a + (luck(2) - 0.5) * 2, 6 + luck(3) * 6, 0))
    stick(m, root, [tip[0], 0.4 + luck(4) * 6 * (1 - far / 12), tip[2]], 0.42, STRAW[i % 2], 1)
  }
}

const model = new Model()

/** Rysuje ozdobę gniazda; `place.size` powiększa ją względem zwykłej. */
export function drawNest(target: Surface, lens: Lens, place: { x: number; y: number; h: number; size: number }, kind: NestKind, seed: number, options: RenderOptions): void {
  const unit = NEST_UNIT * place.size
  const depth = Math.max(0.05, (place.x - lens.x) * lens.fx + (place.y - lens.y) * lens.fy)
  model.begin(0, (lens.focal / depth) * unit)
  if (kind === 'nest') nest(model, seed)
  else if (kind === 'chick') chick(model, seed)
  else hay(model, seed)
  model.paint(target, lens, { x: place.x, y: place.y, h: place.h, facing: hash2(seed, 99) * TURN, unit }, options)
}

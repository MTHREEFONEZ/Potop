import { arc, footLift, leanOf, mix, reeling, SIDES } from './anatomy.ts'
import { add, between, dye, flat, glow, jointOf, type Model, onFront, type Vec } from './model.ts'
import type { Sculpted } from './monsters.ts'

// Utopiec: opuchnięty topielec w strzępach koszuli, z kamieniem na szyi i rzęsą na skórze. Mieszka w kałuży.

const SKIN = dye('#a9b89a', '#64796a', '#2c3d3c')
const BELLY = dye('#c6cba6', '#84927a', '#3e4c46')
const BRUISE = dye('#7c7f92', '#4a4a62', '#242338')
const WEED = dye('#6f9440', '#34562a', '#142a1a')
const SLIME = dye('#a6c84e', '#5c8530', '#24421c')
const HAIR = dye('#3f5a44', '#1c3228', '#0a1816')
const CLOTH = dye('#8d8a74', '#565445', '#2a2a26')
const ROPE = dye('#a58a5c', '#685232', '#33261a')
const ROCK = dye('#8e9298', '#555962', '#2b2d38')
const TEETH = dye('#dcd6a8', '#9c9468', '#4e4a34')
const MOUTH = flat('#0b0f12')
const SOCKET = flat('#101a1c')
const [GLARE, PUPIL] = [glow('#7fe6c0'), glow('#f2fff0')]

const HEAD: Vec = [0, 62, 7]
/** Ręka w spoczynku, w zamachu i przy ciosie. */
const CLAWS: readonly [Vec, Vec, Vec] = [[17, 36, 14], [20, 74, 8], [2, 44, 33]]
const BODY = [
  { y: 27, rx: 7.4, rz: 6 },
  { y: 32, rx: 11.6, rz: 10.4, z: 1.6 },
  { y: 39, rx: 12.6, rz: 12, z: 2.4 },
  { y: 46, rx: 11, rz: 9.2, z: 1.2 },
  { y: 53, rx: 11.6, rz: 7.4, z: 0.4 },
  { y: 57.6, rx: 7.8, rz: 5.4, z: 0.6 },
  { y: 60, rx: 4, rz: 3.8, z: 1.6 },
] as const
const belly = onFront(BODY, 0.5)

function eyes(m: Model): void {
  for (const side of SIDES) {
    m.ball([side * 3.3, 1.2, 6.4], [1.9, 1.7, 1.2], GLARE, 7)
    m.ball([side * 3, 1.2, 7.4], [0.8, 0.8, 0.6], PUPIL, 5)
  }
}

/** Oczy nad wodą, gdy reszta ginie w ciemności. */
export const utopiecLurks = (m: Model): void => m.within(HEAD, [0, 0, 0], () => eyes(m))

/** Mokry strąk: włosy albo wodorosty. */
function wisp(m: Model, from: Vec, long: number, sway: number, thick: number, material = HAIR): void {
  m.tube([from, add(from, [sway * 0.3, -long * 0.5, 0.9]), add(from, [sway, -long, 0.4])], [[thick, thick * 0.6], [thick * 0.9, thick * 0.5], [0.12, 0.1]], material, { sides: 4 })
}

/** Płetwiasta dłoń: cztery długie palce i błona między nimi. */
function paw(m: Model, wrist: Vec, down: Vec, front: Vec, spread: number): void {
  m.along(wrist, [-down[0], -down[1], -down[2]], front, () => {
    m.tube([[0, 1, 0], [0, -3, 0.4], [0, -5, 0.3]], [[2, 1.6], [3.4, 1.8], [3.2, 1.4]], SKIN, { sides: 6 })
    const tips = [-2.7, -0.9, 0.9, 2.7].map((x, i): Vec => [x * (1.7 + spread), -12.4 - [0, 1.8, 1.6, -0.4][i], 1.4])
    tips.forEach((tip, i) => {
      const root: Vec = [(i - 1.5) * 1.8, -4.6, 0.7]
      m.tube([root, add(between(root, tip, 0.55), [0, 0, 1.3]), tip], [1.2, 1, 0.75], SKIN, { sides: 5 })
      m.tube([tip, add(tip, [0, -3, -0.9])], [0.85, 0.1], SOCKET, { sides: 4 })
      if (i > 0) m.patch([[(i - 2) * 1.8, -4.6, 0.6], [(i - 1.5) * 1.8, -4.6, 0.6], between(root, tip, 0.8), add(between(tip, tips[i - 1], 0.5), [0, 3.4, 0]), between([(i - 2.5) * 1.8, -4.6, 0.7], tips[i - 1], 0.8)], WEED)
    })
    m.tube([[2.4, -1.4, 0], [5.6, -4.6, 1.2], [6.6, -8, 0.8]], [1.3, 1.1, 0.6], SKIN, { sides: 5 })
  })
}

function arm(m: Model, side: 1 | -1, hand: Vec, reach: number, sway: number): void {
  const shoulder: Vec = [side * 11.4, 54, 0.6]
  const elbow = jointOf(shoulder, hand, 15, 15, [side, -0.3, -0.5])
  m.ball(shoulder, [4.6, 4.4, 4.2], CLOTH, 7)
  m.tube([shoulder, between(shoulder, elbow, 0.5), elbow], [3.8, 3.7, 2.5], SKIN, { sides: 7 })
  m.ball(elbow, [2.8, 2.7, 2.7], BRUISE, 6)
  m.tube([elbow, between(elbow, hand, 0.35), hand], [2.5, 3.2, 1.8], SKIN, { sides: 7 })
  // Wodorosty zwisają z przedramion.
  for (const t of [0.15, 0.5, 0.85]) wisp(m, add(between(elbow, hand, t), [side * 0.6, -1.6, 0.6]), 8 + t * 5, sway + side * 0.8, 1, t === 0.5 ? SLIME : WEED)
  const down: Vec = reach > 0 ? [0, mix(-1, -0.15, reach), mix(0.4, 1, reach)] : [side * 0.3, -1, 0.5]
  paw(m, hand, down, [0, mix(0.4, 1, reach), mix(1, 0.3, reach)], 0.3 + reach * 0.6)
}

function head(m: Model, jaw: number, dead: boolean, sway: number): void {
  m.loft([{ y: -8, rx: 4, rz: 3.6, z: 2 }, { y: -2, rx: 5.6, rz: 5.4, z: 1.6 }], 8, MOUTH)
  // Żuchwa opada aż na pierś, a z ust leje się woda.
  m.within([0, -3, 0], [0.1 + jaw * 0.62, 0, 0], () => {
    m.loft([{ y: -6.4, rx: 2.9, rz: 2.6, z: 4 }, { y: -3.6, rx: 5.2, rz: 4.9, z: 3 }, { y: -0.6, rx: 5.8, rz: 5.2, z: 1.8 }], 9, SKIN)
    for (const x of [-3.4, -1.9, -0.2, 1.6, 3.2]) m.tube([[x, -1, 6.6 - x * x * 0.16], [x * 1.05, 1.3 + Math.abs(x) * 0.15, 6.9 - x * x * 0.16]], [0.72, 0.1], TEETH, { sides: 4 })
  })
  m.loft([
    { y: -4, rx: 5.2, rz: 4.9, z: 2 },
    { y: -1.4, rx: 7.8, rz: 7, z: 0.8 },
    { y: 2, rx: 7.9, rz: 7.4, z: 0 },
    { y: 6.4, rx: 7.2, rz: 7.2, z: -0.6 },
    { y: 10, rx: 4.8, rz: 5.2, z: -1 },
    { y: 11.6, rx: 1.8, rz: 2, z: -1.2 },
  ], 11, SKIN)
  for (const x of [-3, -1.2, 0.8, 2.7]) m.tube([[x, -3.4, 6.4 - x * x * 0.14], [x, -5.6, 6.8 - x * x * 0.14]], [0.8, 0.1], TEETH, { sides: 4 })
  for (const side of SIDES) {
    m.ball([side * 3.4, 1.1, 5.6], [2.9, 2.6, 1.5], SOCKET, 7)
    // Obwisłe powieki i napuchnięte policzki.
    m.tube([[side * 0.8, 2.8, 7], [side * 3.4, 3.9, 6.9], [side * 6.4, 2, 4.4]], [1, 1.3, 0.6], BRUISE, { sides: 4 })
    m.ball([side * 4.9, -2.2, 4.8], [2.4, 1.9, 1.7], BELLY, 6)
    // Skrzela za uchem.
    for (const y of [-3.6, -1.8, 0]) m.tube([[side * 7.2, y, 1.4], [side * 7.6, y - 0.9, -1.6]], [0.5, 0.3], MOUTH, { sides: 4 })
  }
  m.ball([0, -0.8, 7.2], [1.5, 1.2, 1], SKIN, 5)
  // Mokre włosy oblepiają czaszkę i zwisają na twarz.
  m.loft([{ y: 5.6, rx: 7.7, rz: 7.6, z: -1.2, ragged: 1.6 }, { y: 10.4, rx: 5.6, rz: 5.8, z: -1.2 }, { y: 12.4, rx: 1.8, rz: 2, z: -1.2 }], 10, HAIR)
  for (const [x, z, long, thick] of [[-7.4, 1, 20, 1.7], [-6.2, 4.4, 14, 1.3], [-1, 6.6, 7, 1], [5.6, 4.9, 12, 1.2], [7.3, 1.4, 21, 1.7], [-7, -3, 23, 2], [7, -3, 24, 2], [0, -7.6, 22, 3]] as const) wisp(m, [x, 7, z], long, sway + x * 0.08, thick)
  // Grzywka z rzęsy wodnej i jeden listek.
  wisp(m, [3.2, 9, 5.6], 9, sway, 0.9, SLIME)
  m.ball([-3.4, 10.8, 2.6], [3.4, 0.8, 3], SLIME, 7)
  if (!dead) eyes(m)
}

export function buildUtopiec(m: Model, { jaw, swipe, dead, dizzy, time }: Sculpted): void {
  const sway = dead ? 0 : Math.sin(time * 1.7)
  const swell = dead ? 1 : 1 + Math.sin(time * 1.3) * 0.02
  for (const side of SIDES) {
    const hip: Vec = [side * 5.4, 29, 0]
    const lift = footLift(side, dizzy, time)
    const foot: Vec = [side * 8, 3 + lift, side * 2]
    const knee = jointOf(hip, foot, 13.6, 13.4, [side * 0.5, 0, 1])
    m.tube([hip, between(hip, knee, 0.5), knee], [5.2, 4.8, 3.4], CLOTH, { sides: 7 })
    m.tube([knee, between(knee, foot, 0.4), foot], [3.2, 3.6, 2.2], SKIN, { sides: 7 })
    // Płetwiaste stopy.
    m.tube([[foot[0], 2.4 + lift, foot[2] - 2.4], [foot[0] + side * 0.6, 1.6 + lift, foot[2] + 4], [foot[0] + side * 1.4, 0.8 + lift, foot[2] + 10]], [[2.3, 2], [3.4, 1.5], [5, 0.6]], SKIN, { sides: 6, front: [0, 1, 0] })
    wisp(m, add(knee, [side * 2.4, 0, 2.2]), 11, sway, 1.1, WEED)
  }
  m.bent([0, 30, 0], [leanOf(swipe) + 0.1, 0, sway * 0.04], () => {
    m.loft(BODY.map((ring) => ({ ...ring, rx: ring.rx * swell, rz: ring.rz * swell })), 12, BELLY)
    // Rozdęty brzuch wylewa się spod strzępów koszuli.
    m.loft([{ y: 43, rx: 12.3, rz: 10.6, z: 1.2, ragged: 4.4, folds: 0.04 }, { y: 53, rx: 12.4, rz: 8.3, z: 0.4 }, { y: 58.2, rx: 8.2, rz: 6, z: 0.5 }], 12, CLOTH)
    m.loft([{ y: 26, rx: 9.6, rz: 8.6, z: 0.4, ragged: 2 }, { y: 31.4, rx: 12.2, rz: 10.8, z: 1.5 }], 12, CLOTH)
    for (const [x, y, r] of [[-5, 36, 2], [6.4, 40, 1.6], [-7.4, 41.4, 1.3]] as const) m.ball(belly(x, y), [r, r * 0.8, 0.7], BRUISE, 6)
    m.tube([belly(0.4, 35.6), belly(0, 34.4)], [0.9, 0.6], SOCKET, { sides: 5 })
    // Rzęsa i wodorosty, które wlókł z dna.
    for (const [x, y, r] of [[7.4, 35, 1.7], [-3, 32.6, 1.5], [2.6, 50, 1.9], [-6.6, 48.4, 1.6]] as const) m.ball(add(belly(x, y), [0, 0, 1]), [r, r * 0.7, 0.8], SLIME, 6)
    m.tube([[-11, 56.6, 3], [-4, 47.6, 10.4], [6, 41, 14], [12, 35, 7]], [[1.5, 0.8]], WEED, { sides: 4 })
    for (const [x, y] of [[-4, 47], [1, 44], [6, 40.6], [10, 36.6]] as const) wisp(m, add(belly(x, y), [0, 0, 1.4]), 8 + (Math.abs(x) % 3) * 2, sway, 0.95, x % 2 ? SLIME : WEED)

    const [from, to, t] = swipe < 0.5 ? [CLAWS[0], CLAWS[1], swipe * 2] : [CLAWS[1], CLAWS[2], swipe * 2 - 1]
    arm(m, 1, between(from, to, t), Math.min(1, swipe * 2), sway)
    arm(m, -1, [-17, 35 + sway + arc(swipe) * 22, 15 + arc(swipe) * 5], arc(swipe) * 0.8, sway)

    // Stryczek i kamień, z którym go utopiono.
    m.tube([0, 1, 2, 3, 4, 5, 6, 7].map((i): Vec => [Math.sin((i * Math.PI) / 4) * 6.6, 58.4 - Math.cos((i * Math.PI) / 4) * 1.2, 1.4 + Math.cos((i * Math.PI) / 4) * 5.8]), [1.2], ROPE, { sides: 5, closed: true })
    m.tube([[2, 57, 7], [3 + sway * 0.5, 50.4, 10.6]], [0.9], ROPE, { sides: 4 })
    m.within([3.2 + sway * 0.7, 46.4, 12], [0.1, 0.3, sway * 0.1], () => {
      m.ball([0, 0, 0], [4.2, 4.6, 3.2], ROCK, 7)
      m.tube([[-4.1, 0.4, 0.6], [0, 0.8, 3.5], [4.1, 0.4, 0.6]], [0.7], ROPE, { sides: 4 })
    })
    m.tube([[0, 57, 1.4], [0, 61, 4.4]], [4.4, 4.2], SKIN, { sides: 8 })
    m.within(HEAD, reeling([0.04 - jaw * 0.12, sway * 0.1, dead ? 0.35 : 0.1], dizzy, time), () => head(m, jaw, dead, sway))
  })
}

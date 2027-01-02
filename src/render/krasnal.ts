import { accentOf, blade, cutAt, FIGURE_FLAME, handOf, INK, SIDES } from './body.ts'
import type { Posed } from './figures.ts'
import { add, between, dye, flat, glow, jointOf, type Dye, type Model, type Ring, type Vec } from './model.ts'
import { pack } from './palette.ts'
import { hash2 } from './spray.ts'

// Krasnal, czarodziej od siedmiu boleści: przysadzisty, z nosem jak kartofel, w kapturze zszytym z dwóch różnych
// i w szacie, której połówki pomylił przy krojeniu. Zamiast świecy nosi na dłoni widmową czaszkę w turkusowym ogniu.

const PLUM = dye('#8a5f74', '#5c3a4c', '#341f2c')
const MOSS = dye('#6b8040', '#425028', '#232c16')
const HEM = dye('#5a4038', '#38272a', '#1d1418')
const SKIN = dye('#f0b890', '#c98560', '#8a4c3c')
const BLUSH = dye('#f2a888', '#d07a5c', '#94483c')
const BEARD = dye('#eeece2', '#bcb8ae', '#77737a')
const BEARD_DARK = dye('#d2cec4', '#98948e', '#5c5862')
const BELT = dye('#6a4c40', '#40302c', '#211818')
const STEEL = dye('#f0f2f0', '#a9aeb2', '#5f656e')
const RING = dye('#ffe98a', '#dba425', '#8a5a1c')
const SOLE = dye('#5c453c', '#3a2b2a', '#1e1618')
const THREAD = flat('#17101a')
/** Widmowy ogień na dłoni krasnala. */
export const GHOST_FIRE = pack('#3df0b8')
const FLAME = ['#1d8f78', '#2fd6a6', '#6ff7cf', '#d6fff0'].map(glow)
const BONE = glow('#a8ffe2')
const SOCKETS = flat('#0f5a4c')

/** Lewa połowa stroju jest śliwkowa, a prawa zielona. Świeca płonie nad śliwkowym rękawem. */
const clothOf = (side: number): Dye => (side > 0 ? PLUM : MOSS)

/** Połowa bryły z poziomych przekrojów, od kąta `from` do `to` (0 – przód, π – plecy), po stronie `side`. */
function shell(m: Model, rings: readonly Ring[], side: number, from: number, to: number, material: Dye, parts = 5): void {
  const rows = rings.map(({ y, rx, rz, x = 0, z = 0, folds = 0, ragged = 0 }) =>
    Array.from({ length: parts + 1 }, (_, i): Vec => {
      const angle = from + ((to - from) * i) / parts
      const near = i % 2 ? 1 - folds : 1
      return [x + side * Math.sin(angle) * rx * near, y + (i % 2 ? ragged : 0), z + Math.cos(angle) * rz * near]
    }),
  )
  m.merged(() => {
    for (let row = 1; row < rows.length; row++) m.ribbon(rows[row - 1], rows[row], material)
  })
}

/** Sękata dłoń z grubymi palcami. `open` – otwarta do góry, a nie zaciśnięta. */
function knobbly(m: Model, hand: Vec, side: number, open: boolean): void {
  if (!open) {
    m.ball(hand, [5, 4.6, 4.8], SKIN, 7)
    for (let i = 0; i < 4; i++) {
      const at = (x: number, y: number, z: number): Vec => add(hand, [side * (x - 3 + i * 2.2), y, z])
      m.tube([at(0, 1.6, 2.6), at(0, 0.4, 6), at(0, -3.4, 6.2), at(0, -5.4, 3.8)], [1.6, 1.9, 1.5, 1.6], i % 2 ? SKIN : BLUSH, { sides: 5 })
    }
    m.tube([add(hand, [-side * 4, 0.6, 2]), add(hand, [-side * 6.4, -2.4, 5])], [1.9, 1.7], SKIN, { sides: 5 })
    m.tube([add(hand, [side * 0.2, -0.4, 7.4]), add(hand, [side * 2.4, -0.4, 7.4])], [[1, 1.4]], RING, { sides: 5 })
    return
  }
  m.ball(hand, [5.8, 2.6, 5], SKIN, 8)
  const fingers: readonly (readonly [number, number, number])[] = [[-7.4, 5.4, 1], [-3, 7, 4.6], [1.6, 7.2, 5], [6.4, 6, 2.4]]
  for (const [x, up, z] of fingers) m.tube([add(hand, [x * 0.6, 0.6, z * 0.6]), add(hand, [x, up * 0.35, z]), add(hand, [x * 1.22, up, z * 1.1])], [1.9, 1.5, 1.9], SKIN, { sides: 5 })
}

/** Widmowa czaszka w turkusowym ogniu, lekko przekrzywiona, jakby sama nie wiedziała, co tu robi. */
export function ghostSkull(m: Model, [x, y, z]: Vec, t: number, size = 1): void {
  const bob = Math.sin(t * 2.6) * 0.7
  m.within([x, y + bob, z], [0.05, Math.sin(t * 1.3) * 0.35, 0.16 + Math.sin(t * 1.9) * 0.08], () => {
    const s = (v: number) => v * size
    // Płomienie za czaszką i ponad nią.
    for (let i = 0; i < 7; i++) {
      const angle = (i / 7) * Math.PI * 2 + t
      const tall = s(9 + hash2(i, Math.floor(t * 8)) * 8)
      const [fx, fz] = [Math.cos(angle) * s(4.4), Math.sin(angle) * s(2) - s(5)]
      m.tube([[fx, s(-5), fz], [fx * 1.3, s(1), fz], [fx * 0.7, s(1) + tall, fz]], [s(1.6), s(2.5), 0.1], FLAME[i % 2], { sides: 5 })
    }
    m.ball([0, s(1.6), 0], [s(5.4), s(5.2), s(4.6)], BONE, 9)
    m.ball([0, s(-2.6), s(1)], [s(3), s(2.4), s(3)], BONE, 7)
    for (const side of SIDES) m.ball([side * s(2), s(0.6), s(4)], [s(1.5), s(1.5), s(0.9)], SOCKETS, 6)
    m.patch([[s(-0.7), s(-1.5), s(4.7)], [s(0.7), s(-1.5), s(4.7)], [0, s(0.1), s(4.9)]], SOCKETS)
    for (const tooth of [-1.5, -0.5, 0.5, 1.5]) m.box([s(tooth), s(-3.6), s(3.7)], [s(0.45), s(1.5), s(0.5)], SOCKETS)
  })
  m.shine([x, y + 2, z], 15 * size, GHOST_FIRE)
}

/** Kaptur zszyty z dwóch: po bokach uszy, z przodu nos, a oczy to dwie dziurki wielkości guzika. */
function head(m: Model, t: number, awake: boolean, sway: number, talk: number): void {
  const droop = awake ? 0 : 1
  const hem: Ring[] = [
    { y: -7, rx: 16.4, rz: 14, z: -1 },
    { y: -1, rx: 15.6, rz: 14.4, z: -0.6 },
    { y: 8, rx: 12.8, rz: 12.6, z: -0.8 },
    { y: 18, rx: 9.4, rz: 9.4, z: -1.6, x: sway * 0.6 },
    { y: 27, rx: 6, rz: 6, z: -3 - droop * 2, x: sway * 1.6 },
    { y: 34 - droop * 3, rx: 3.6, rz: 3.8, z: -5 - droop * 5, x: sway * 3 },
  ]
  // Twarz pod kapturem tonie w cieniu.
  m.ball([0, -1, 1], [12, 9, 11], BLUSH, 9)
  for (const side of SIDES) {
    shell(m, hem, side, 0.1, Math.PI, clothOf(side), 6)
    shell(m, [{ ...hem[0], y: -8.2, rx: 16.8, rz: 14.4 }, { ...hem[0], y: -5.4, rx: 16.9, rz: 14.7 }], side, 0.5, Math.PI, HEM, 5)
    // Spiczaste uszy sterczą na boki przez rozcięcia.
    m.tube([[side * 12.4, 1.4, 2], [side * 17.4, 4.6, 1.6], [side * 22.6, 9.4 + Math.sin(t * 3 + side) * 0.5, 0.6]], [[2.6, 1.4], [2.5, 1], [0.15, 0.15]], SKIN, { sides: 5 })
    m.tube([[side * 14.4, 2.8, 2.9], [side * 18.4, 5.4, 2.4]], [[1, 0.5], [0.2, 0.2]], BLUSH, { sides: 4 })
    const [ex, ey, ez] = [side * 6.4, 5.4, 11.6]
    if (awake) m.ball([ex, ey, ez], [1.25, 1.9, 1.2], INK, 7)
    else m.tube([[ex - 1.8, ey, ez], [ex + 1.8, ey - 0.4, ez]], [0.5], INK, { sides: 4 })
  }
  // Przód kaptura schodzi klinem na nos.
  for (const side of SIDES) m.patch([[0, 15, 9.6], [side * 2.6, 13.4, 10.2], [side * 5, 4, 13], [0, 3.4, 15.2]], clothOf(side))
  for (let i = 0; i < 6; i++) {
    const y = 5.6 + i * 4.3
    const z = 15 - (y - 3) * 0.44
    m.tube([[-1.3, y - 0.5, z - 0.2], [0, y, z + 0.4], [1.3, y + 0.5, z - 0.2]], [0.42], THREAD, { sides: 4 })
  }
  // Czubek zagina się i opada.
  const tip: Vec = [sway * 3, 34 - droop * 3, -5 - droop * 5]
  m.tube([add(tip, [0, -3, 0.6]), add(tip, [sway * 0.6 - 2, 3, 0]), add(tip, [sway * 1.4 - 7, 3.6, 1]), add(tip, [sway * 2 - 11.4, -2.6, 1.6])], [3.6, 4, 4, 1.7], MOSS, { sides: 7 })

  // Nos jak kartofel, z dwiema dziurami i plamkami.
  m.merged(() => {
    m.tube([[0, 5, 11], [0, 1.4, 16], [0, -3, 18.6]], [3.6, 4.6, 5.2], SKIN, { sides: 8 })
    for (const side of SIDES) m.ball([side * 4, -3.6, 15.6], [2.7, 2.5, 2.8], SKIN, 6)
  })
  m.ball([0, -4.2, 20.4], [3.6, 2.8, 2.6], BLUSH, 7)
  for (const side of SIDES) m.ball([side * 2.4, -6.4, 18.8], [1, 0.6, 1], INK, 5)
  m.ball([2, 1.4, 20.2], [0.8, 0.9, 0.4], BLUSH, 5)

  // Broda większa od głowy; przy gadaniu podskakuje.
  m.within([0, -7, 6], [talk * 0.22, 0, 0], () => {
    const curl = Math.sin(t * 1.7) * 0.6
    m.loft([
      { y: -21, rx: 3, rz: 2.6, z: 5, x: curl },
      { y: -16, rx: 9, rz: 5.4, z: 5, x: curl * 0.6 },
      { y: -8, rx: 13, rz: 7.4, z: 4.4 },
      { y: -1, rx: 11.6, rz: 7.6, z: 4 },
      { y: 2.6, rx: 7, rz: 5, z: 3.4 },
    ], 12, BEARD)
    const locks = m.detailed ? 22 : 11
    const tuft = (i: number) => {
      const u = (i / (locks - 1)) * 2 - 1
      const top = -2 - hash2(i, 21) * 8
      const long = 6 + hash2(i, 22) * 7 + (1 - Math.abs(u)) * 4
      const z = 11.6 - u * u * 5.4
      m.tube([[u * 11.6, top, z], [u * 12.4, top - long * 0.5, z + 0.6], [u * 10 + curl * 0.6, top - long, z - 0.6]], [1.9, 1.5, 0.12], i % 3 === 1 ? BEARD_DARK : BEARD, { sides: 4 })
    }
    // Kosmyki zlewają się w jedną brodę, a osobno widać tylko kilka.
    m.merged(() => Array.from({ length: locks }, (_, i) => i).filter((i) => i % 5 !== 2).forEach(tuft))
    for (let i = 2; i < locks; i += 5) tuft(i)
  })
  for (const side of SIDES) {
    const flick = Math.sin(t * 2.2 + side) * 0.7
    m.tube([[side * 0.6, -7, 17.4], [side * 6, -7.6, 16.4], [side * 11.6, -7.8, 13], [side * 18, -5.4 + flick, 11.4]], [[3, 2.6], [3.6, 2.6], [2.5, 1.8], [0.12, 0.12]], BEARD, { sides: 6 })
  }
}

export function buildGnome(m: Model, { look, stance, candle, gaze = 0, stride = 0, blade: held, pose, talk = 0 }: Posed, t: number): void {
  const accent = accentOf(look)
  const awake = pose.shut <= 0.5
  const show = stance === 'show'
  const sunk = pose.crouch * 9 + pose.kneel * 6
  const up = awake ? Math.sin(t * 2.5) * 0.6 : 0
  // Buja się na boki jak kaczka, także wtedy, gdy stoi.
  const waddle = awake ? stride * 0.13 + Math.sin(t * 1.4) * 0.03 : 0

  for (const side of SIDES) {
    const step = stride * side
    const lift = Math.max(0, step) * 3
    const foot: Vec = [side * 11, 2.4 + lift, 8 + step * 7]
    m.tube([[side * 8, 15 - sunk * 0.6, 0], add(foot, [0, 2.4, -4])], [5, 3.8], SKIN, { sides: 6 })
    m.within(foot, [0, side * 0.28, 0], () => {
      m.box([0, -1.7, 1.6], [7.4, 1.5, 13], SOLE)
      m.ball([0, 0.6, 0], [4.8, 2.7, 6.4], SKIN, 8)
      for (let i = 0; i < 5; i++) m.ball([side * (-3.8 + i * 1.9), 0, 6.6 - i * 0.7], [1.5 - i * 0.14, 1.6 - i * 0.1, 2], i % 2 ? BLUSH : SKIN, 5)
      m.tube([[-4.9, -0.8, 2], [0, 3.5, 2.6], [4.9, -0.8, 2]], [[1.1, 0.5]], SOLE, { sides: 4, front: [0, 0, 1] })
    })
  }

  m.enter([0, -sunk, 0], [0, 0, waddle])
  const floor = sunk + 1
  const hem = (y: number) => Math.max(y, floor + (y - 1) * 0.35)
  const drag = -stride * 1.2
  const robe: Ring[] = [
    { y: hem(1), rx: 27, rz: 19, z: -5 + drag, folds: 0.16, ragged: 0.6 },
    { y: hem(5), rx: 21.6, rz: 16.6, z: -2.6 + drag * 0.5, folds: 0.07 },
    { y: hem(15), rx: 17.6, rz: 14.4, z: -1, folds: 0.05 },
    { y: 27, rx: 15, rz: 12.6, z: -0.4 },
    { y: 37 + up, rx: 14.6, rz: 11.6 },
    { y: 42 + up, rx: 9.6, rz: 8.6 },
  ]
  for (const side of SIDES) {
    shell(m, robe, side, 0.5, Math.PI, clothOf(side), 7)
    // Postrzępiony tren ciągnie się po ziemi.
    for (let i = 0; i < 4; i++) {
      const angle = 1 + i * 0.55
      const far = 27 + hash2(i, side + 5) * 8
      const at = (a: number, r: number): Vec => [side * Math.sin(a) * r, hem(1.4), Math.cos(a) * r * 0.72 - 5 + drag]
      m.patch([at(angle - 0.24, 24), at(angle, far), at(angle + 0.24, 24)], clothOf(side))
    }
    // Spód ma kolory na odwrót.
    const panel = [[40, 3.6, 11.4], [27, 5.6, 13.4], [13, 7.4, 14.8], [hem(2), 8.4, 16]] as const
    m.merged(() => m.ribbon(panel.map(([y, , z]): Vec => [0, y, z]), panel.map(([y, wide, z]): Vec => [side * wide, y, z - 1.4]), clothOf(-side)))
    m.patch([[0, hem(2), 16], [side * 8.4, hem(2), 14.6], [side * (10 - side), hem(0.8), 21], [side * 3, hem(0.8), 19.4]], clothOf(-side))
  }
  m.loft([{ y: 2, rx: 11, rz: 9 }, { y: 26, rx: 11.6, rz: 10 }], 9, HEM)
  for (let i = 0; i < 4; i++) m.tube([[-1.2, 7 + i * 5, 15.8 - i * 0.6], [1.2, 8 + i * 5, 15.8 - i * 0.6]], [0.4], THREAD, { sides: 4 })

  m.hinge([0, 24, 0], [pose.pitch * 0.9 + 0.06, 0, pose.roll])
  // Pas z klamrą wielką jak u konia.
  m.loft([{ y: 22, rx: 15.6, rz: 13.8 }, { y: 27, rx: 15.2, rz: 13.4 }], 11, BELT)
  for (const [x, y, wide, tall] of [[0, 28.4, 10.4, 1.9], [0, 20.8, 10.4, 1.9], [-4.4, 24.6, 1.9, 8], [4.4, 24.6, 1.9, 8]] as const) m.box([x, y, 14.6], [wide, tall, 1.6], STEEL)
  m.box([-1.6, 24.6, 14.8], [4.6, 1.1, 1.3], STEEL)
  // Szalik w kolorze gracza i sakiewka.
  m.loft([{ y: 37.4 + up, rx: 14.8, rz: 12.2, folds: 0.08 }, { y: 41.6 + up, rx: 13, rz: 11.4, folds: 0.06 }], 12, accent)
  m.tube([[-8, 38 + up, -10], [-11, 29, -13.4], [-10, 20 + Math.sin(t * 2) * 0.8, -15.4]], [[2.6, 0.9], [3, 0.9], [3.2, 0.7]], accent, { sides: 5, front: [0, 0, -1] })
  m.ball([-13.4, 18.6, 7], [3.4, 3.9, 3], BELT, 6)
  m.tube([[-13.4, 21.4, 7], [-13.4, 23, 7]], [1.3, 2], accent, { sides: 5 })

  const reach = (side: 1 | -1, hand: Vec, open: boolean) => {
    const shoulder: Vec = [side * 13, 36 + up, 0]
    const elbow = jointOf(shoulder, hand, 12.5, 12.5, [side, -0.8, -0.4])
    const cuff = between(elbow, hand, 0.78)
    m.merged(() => {
      m.ball(shoulder, [6.4, 6, 6.2], clothOf(side), 7)
      m.tube([shoulder, elbow, cuff], [6, 6.6, 7.4], clothOf(side), { sides: 7 })
    })
    // Rękaw zwisa jak worek.
    m.tube([elbow, add(between(elbow, cuff, 0.6), [side * 1.4, -7, 0]), add(cuff, [0, -6, 0])], [[3, 5], [3.4, 5], [1.6, 4]], clothOf(side), { sides: 6 })
    m.tube([between(elbow, hand, 0.7), between(elbow, hand, 0.84)], [7.9], HEM, { sides: 7 })
    m.tube([cuff, hand], [3.6, 3.2], SKIN, { sides: 6 })
    knobbly(m, hand, side, open)
  }
  const posed = (side: 1 | -1, calm: Vec) => handOf(pose, side, calm, side < 0 ? [-26, 22, 4] : [27, 44, 2])
  if (pose.limp > 0.5) {
    reach(-1, posed(-1, [-20, 22, 8]), false)
    reach(1, posed(1, [20, 22, 8]), true)
  } else {
    const calm: Vec = show ? [-22, 46 + Math.sin(t * 7) * 2.4, 10] : [-21, 21 + up, 9 - stride * 5]
    const hand = posed(-1, held ? add(cutAt(held.swing), [-3, -14, 4]) : calm)
    if (held) blade(m, hand, held)
    reach(-1, hand, show)
    const lit = candle || show
    const other = posed(1, lit ? [FIGURE_FLAME[0] + 4, FIGURE_FLAME[1] - 17, FIGURE_FLAME[2]] : [21, 21 + up, 9 + stride * 5])
    reach(1, other, lit || pose.arms > 0.4)
    if (lit) ghostSkull(m, add(other, [0, 14, 3]), t, 1.15)
  }
  const sway = awake ? Math.sin(t * 1.6) * 0.7 - stride * 1.6 - gaze * 1.4 : 1.4
  m.within([0, 46 + up * 1.2, 3], [awake ? pose.head * 0.9 + 0.05 : 0.12, awake ? -gaze * 0.9 : 0, (awake ? Math.sin(t * 1.1) * 0.05 + talk * Math.sin(t * 3) * 0.06 : 0.2) - waddle * 0.6], () => head(m, t, awake, sway, talk * (0.5 + 0.5 * Math.sin(t * 15))))
}

/** Strój krasnala z bliska: dwa różne rękawy, ciemny mankiet i skóra. */
export const GNOME_SKIN: { plum: Dye; moss: Dye; hem: Dye; skin: Dye; blush: Dye; ring: Dye } = { plum: PLUM, moss: MOSS, hem: HEM, skin: SKIN, blush: BLUSH, ring: RING }

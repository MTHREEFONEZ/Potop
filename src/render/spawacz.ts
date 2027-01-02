import { HELD } from './armory.ts'
import { accentOf, arm, band, blade, candleIn, cutAt, eye, FIGURE_FLAME, fist, handOf, SIDES } from './body.ts'
import type { Posed } from './figures.ts'
import { add, between, dye, flat, glow, onFront, type Dye, type Model, type Ring, type Vec } from './model.ts'
import { pack } from './palette.ts'
import { hash2 } from './spray.ts'

// Pies, magiczny spawacz: czekoladowy labrador na dwóch łapach, w skórzanym fartuchu, wielkich rękawicach
// i stalowej masce, którą nosi zadartą na łeb, a w ciemności opuszcza na pysk.

const FUR = dye('#9a6040', '#5f3623', '#331b12')
const DARK_FUR = dye('#74452e', '#43251a', '#22120c')
const MUZZLE = dye('#b08a70', '#7a5644', '#45291f')
const NOSE = dye('#6a5560', '#251a20', '#0c080b')
const HIDE = dye('#9c5c38', '#63361f', '#341a10')
const WORN = dye('#b9794a', '#7c482a', '#452515')
const GLOVE = dye('#cfa878', '#94703f', '#553c22')
const STEEL = dye('#7d868f', '#3a4048', '#15181d')
const EDGE = dye('#d6b894', '#7b6a5a', '#3a322e')
const BRASS = dye('#ffe08a', '#c8952f', '#6f4a18')
const RUBBER = dye('#4a4a52', '#1f1f26', '#0a0a0e')
const AMBER = flat('#e59a24')
const TONGUE = flat('#c4525c')
const VIOLET = glow('#8a4fe0')
const GREEN = glow('#7dff6a')
/** Łuk spawarki: biało-niebieski błysk. */
export const ARC_LIGHT = pack('#9fd4ff')
const ARC = glow('#eaf6ff')

const SKULL: readonly Ring[] = [
  { y: -1, rx: 5, rz: 5.4, z: 0 },
  { y: 3, rx: 7.4, rz: 7.6, z: 1 },
  { y: 9, rx: 8.6, rz: 8.4, z: 0.6 },
  { y: 14, rx: 7.8, rz: 7.8, z: 0 },
  { y: 17.4, rx: 4.6, rz: 5, z: -0.6 },
]
const CHEST: readonly Ring[] = [
  { y: 41, rx: 10.4, rz: 8.6 },
  { y: 49, rx: 11.6, rz: 9.4 },
  { y: 57, rx: 12.8, rz: 9 },
  { y: 61.6, rx: 10.4, rz: 7.4 },
  { y: 65, rx: 6.4, rz: 6 },
]

/** Maska na zawiasie: `down` 0 – zadarta na czoło, 1 – na pysku. */
function visor(m: Model, down: number, lit: boolean): void {
  m.within([0, 11 + (1 - down) * 2.4, -1 - (1 - down) * 2], [-1.34 * (1 - down), 0, 0], () => {
    // Skorupa jest otwarta od tyłu, więc lepi się ją tyłem do przodu.
    m.within([0, 0, 0], [0, Math.PI, 0], () => {
      m.loft([{ y: -17, rx: 6.4, rz: 13, z: -5.6 }, { y: -12, rx: 9, rz: 14.6, z: -5 }, { y: -2, rx: 11, rz: 14.4, z: -4 }, { y: 5, rx: 10.8, rz: 12.4, z: -2.6 }, { y: 9.4, rx: 7.6, rz: 8.6, z: -1.4 }, { y: 10.8, rx: 1.4, rz: 2, z: -1 }], 10, STEEL, { gap: 1.1 })
      m.loft([{ y: -17.6, rx: 6.8, rz: 13.4, z: -5.6 }, { y: -16, rx: 7.2, rz: 13.8, z: -5.5 }], 10, EDGE, { gap: 1.1 })
    })
    m.box([0, 0.4, 17.6], [15, 7.6, 2.4], STEEL)
    m.patch([[-6, -2, 19.1], [6, -2, 19.1], [6, 2.8, 19.1], [-6, 2.8, 19.1]], lit ? GREEN : VIOLET)
    if (lit) m.shine([0, 0.4, 19.4], 6, pack('#7dff6a'))
    for (const side of SIDES) {
      m.ball([side * 11.2, 0.6, 0], [1.9, 3.2, 3.2], RUBBER, 7)
      m.ball([side * 12.6, 0.6, 0], [0.9, 1.7, 1.7], BRASS, 6)
      m.ball([side * 6.6, 7, 11], [0.7, 0.7, 0.7], EDGE, 5)
    }
  })
}

/** Łeb: krótki pysk, oklapłe uszy, bursztynowe oczy. */
function head(m: Model, t: number, awake: boolean, mask: number, talk: number): void {
  const at = onFront(SKULL, 0.3)
  m.loft([{ y: -6, rx: 7, rz: 6.6 }, { y: -1, rx: 5.8, rz: 6 }, { y: 3, rx: 6, rz: 6.4 }], 9, FUR)
  m.loft(SKULL, 10, FUR)
  const jaw = talk * 0.42
  m.tube([[0, 6.4, 5], [0, 5.2, 11], [0, 4.6, 16]], [[5.4, 4], [4.4, 3.1], [3.7, 2.6]], FUR, { sides: 9, front: [0, 1, 0] })
  m.tube([[0, 4.8, 11.4], [0, 4.4, 16.4]], [[4.6, 2.7], [3.9, 2.4]], MUZZLE, { sides: 8, front: [0, 1, 0] })
  m.within([0, 2.6, 6], [jaw, 0, 0], () => {
    m.tube([[0, 0, 0], [0, 0, 5], [0, 0.2, 9]], [[3.9, 1.8], [3.4, 1.5], [2.3, 1.1]], MUZZLE, { sides: 7, front: [0, 1, 0] })
    if (talk > 0.25) m.ball([0, 1.4, 5.4], [1.9, 0.6, 3.6], TONGUE, 6)
  })
  m.ball([0, 6.2, 17.4], [2.5, 1.9, 1.7], NOSE, 7)
  for (const side of SIDES) {
    eye(m, at, side * 4, 10.8, side, AMBER, awake)
    m.ball([side * 4, 13.6, 7.4], [2.3, 0.9, 1], DARK_FUR, 6)
    // Ucho: miękki płat, który zwisa i kołysze się w marszu.
    const sway = Math.sin(t * 2.1 + side) * 0.5
    const root: Vec = [side * 7.2, 14.4, -0.6]
    m.tube([root, [side * 10.8, 11.6, 0.4], [side * 12.2 + sway, 5, 1.2], [side * 11 + sway, -1.4, 1.8]], [[2.4, 2], [3.9, 1.2], [4.2, 1.1], [1.4, 0.6]], DARK_FUR, { sides: 6, front: [0, 0, 1] })
  }
  visor(m, mask, mask > 0.9 && awake)
}

/** Spawarka w garści i kabel, który biegnie od niej do butli na plecach. */
function torchIn(m: Model, hand: Vec, way: Vec, arc: number, sway: number): void {
  m.along(hand, way, [0.3, 0.4, 1], () => HELD.torch(m), 0.44)
  const end = add(hand, way, -6)
  m.tube([end, [end[0] * 1.12 - 1, end[1] - 13, end[2] + 3 + sway], [-15, 31, -4 + sway], [-10, 38, -10], [-5, 50, -11]], [1.1], RUBBER, { sides: 5 })
  if (arc <= 0) return
  const long = Math.hypot(...way) || 1
  const tip = add(hand, [way[0] / long, way[1] / long, way[2] / long], 17)
  m.ball(tip, [1.5 + arc, 1.5 + arc, 1.5 + arc], ARC, 6)
  m.shine(tip, 9 + arc * 9, ARC_LIGHT)
}

export function buildWelder(m: Model, { look, stance, candle, gaze = 0, stride = 0, blade: held, pose, mask = 0, arc = 0, talk = 0 }: Posed, t: number): void {
  const accent = accentOf(look)
  const awake = pose.shut <= 0.5
  const show = stance === 'show'
  const sunk = pose.crouch * 15 + pose.kneel * 11
  const hem = (y: number) => Math.max(y, sunk + 1.5 + (y - 21) * 0.4)
  const up = awake ? Math.sin(t * 2.3) * 0.7 : 0
  const sway = awake ? Math.sin(t * 1.5) * 1 : 0

  // Łapy: grube udo, a niżej psi staw skokowy i wielka stopa z pazurami.
  for (const side of SIDES) {
    const step = stride * side
    const foot = Math.max(0, step) * 3.4
    const knee: Vec = [side * (6.8 + pose.crouch * 2.6), 25 + foot * 0.6 - sunk * 0.3, 3 + step * 5 + sunk * 0.75]
    const hock: Vec = [side * 6.8, 11 + foot - pose.kneel * 4, -2.4 + step * 7]
    const paw: Vec = [side * 7, 2.6 + foot, step * 8 - pose.kneel * 6]
    m.tube([[side * 5, 41 - sunk, 0], knee], [6.4, 5.6], FUR, { sides: 7 })
    m.tube([knee, hock, paw], [5, 3.4, 3.8], FUR, { sides: 7 })
    m.within(paw, [pose.kneel * 1.1, side * 0.22, 0], () => {
      m.ball([0, 0.4, 3], [4.6, 2.9, 6.2], FUR, 8)
      for (const x of [-2.6, 0, 2.6]) {
        m.ball([x, -0.2, 8], [1.7, 1.9, 2.1], MUZZLE, 6)
        m.tube([[x, -0.6, 9.4], [x, -1.8, 11.6]], [0.7, 0.1], NOSE, { sides: 4 })
      }
    })
  }

  m.enter([0, -sunk, 0], [0, 0, 0])
  // Ogon merda.
  const wag = awake ? Math.sin(t * (show || talk > 0 ? 9 : 4)) * (show || talk > 0 ? 9 : 4) : 0
  m.tube([[0, 42, -7], [wag * 0.4, 40, -15], [wag, 46, -22], [wag * 1.5, 54, -24]], [3.4, 3.1, 2.4, 0.7], FUR, { sides: 6 })
  // Fartuch do łydek, poplamiony i przypalony.
  const apron = (y: number, wide: number, deep: number): Vec[] => [-1, -0.5, 0, 0.5, 1].map((u) => [u * wide + sway * (1 - y / 45) * 0.8, y + Math.abs(u) * 1.4, deep - u * u * 5.4])
  const rows = [apron(44, 10.6, 10.4), apron(33, 12.6, 12.6), apron(hem(20), 13.6, 14 + Math.abs(stride) * 2.4), apron(hem(13), 13.8, 14.4 + Math.abs(stride) * 3)]
  m.merged(() => {
    for (let i = 1; i < rows.length; i++) m.ribbon(rows[i - 1], rows[i], HIDE)
  })
  m.ribbon(rows[3].map((p) => add(p, [0, 1.6, 0.3])), rows[3].map((p) => add(p, [0, 0, 0.3])), WORN)
  m.patch([[-7.4, 31, 12.4], [1, 31.4, 13.5], [0.6, 21.6, 14.7], [-7.8, 21.4, 13.6]], WORN)
  m.loft([{ y: 30, rx: 9.6, rz: 8.4 }, { y: 43, rx: 10.2, rz: 8.6 }], 9, DARK_FUR)

  m.hinge([0, 43, 0], [pose.pitch, 0, pose.roll])
  const chest = CHEST.map((ring) => (ring.y > 50 ? { ...ring, y: ring.y + up } : ring))
  const front = onFront(chest, 0.6)
  m.loft(chest, 11, FUR)
  // Kępki sierści na barkach i piersi.
  if (m.detailed) {
    for (let i = 0; i < 16; i++) {
      const [a, y] = [hash2(i, 41) * 6.28, 47 + hash2(i, 42) * 13]
      const out: Vec = [Math.sin(a), -0.5, Math.cos(a)]
      m.tube([[out[0] * 11, y + up, out[2] * 8], [out[0] * 13.2, y - 2.4 + up, out[2] * 9.8]], [1.7, 0.2], DARK_FUR, { sides: 4 })
    }
  }
  const bib = [43, 50, 57.4 + up]
  m.merged(() => {
    for (const [a, b] of [[-1, 0], [0, 1]] as const) m.ribbon(bib.map((y, i) => front(a * (9 - i * 1.3), y)), bib.map((y, i) => front(b * (9 - i * 1.3), y)), HIDE)
  })
  m.tube([front(-6.2, 57.6 + up), front(0, 57.2 + up), front(6.2, 57.6 + up)], [0.7], WORN, { sides: 4 })
  for (const side of SIDES) {
    m.tube([front(side * 5.6, 57 + up), [side * 8, 63.4 + up, 3], [side * 7.4, 62.6 + up, -5], [side * 3, 50, -10]], [[1.7, 0.7]], WORN, { sides: 4, front: [0, 0.4, 1] })
    m.box(add(front(side * 5.7, 58.4 + up), [0, 0, 0.8]), [3.6, 3.4, 1.3], BRASS)
    m.box(add(front(side * 5.7, 58.4 + up), [0, 0, 1.5]), [1.7, 1.6, 0.6], HIDE)
  }
  // Chusta w kolorze gracza zawiązana pod szyją.
  m.loft([{ y: 61 + up, rx: 9, rz: 8, z: 0.4, folds: 0.08 }, { y: 65 + up, rx: 7.4, rz: 7.2, z: 0.4, folds: 0.06 }], 11, accent)
  m.patch([[-5, 62 + up, 8.4], [5, 62 + up, 8.4], [0.6 + sway * 0.3, 53 + up, 11]], accent)
  // Pas z kieszeniami: elektrody, młotek i szczypce.
  m.loft([{ y: 40.4, rx: 11.2, rz: 10.4 }, { y: 44, rx: 11, rz: 10.2 }], 11, WORN)
  m.box([0, 42.2, 10.8], [5, 4.6, 1.4], BRASS)
  for (const side of SIDES) {
    m.box([side * 12, 37, 3], [4.8, 8, 7], side < 0 ? HIDE : WORN)
    m.ball([side * 14.2, 38.6, 3], [0.8, 0.8, 0.8], BRASS, 5)
  }
  for (const [x, z, tall] of [[-12.6, 1, 8], [-11.6, 3, 9.6], [-12.8, 5, 7]]) m.tube([[x, 39, z], [x * 1.02, 39 + tall, z]], [0.7], STEEL, { sides: 4 })
  m.tube([[12.4, 39, 2], [12.8, 47, 1.6]], [0.9], WORN, { sides: 4 })
  m.box([12.8, 47.6, 2], [2.6, 2.6, 6], STEEL)
  // Butla z gazem na plecach.
  m.tube([[0, 40, -11.6], [0, 42, -11.6], [0, 57, -11.6], [0, 60, -11.6]], [[2, 2], [4.6, 4.6], [4.6, 4.6], [1.6, 1.6]], STEEL, { sides: 8 })
  m.tube([[0, 47, -11.6], [0, 49.4, -11.6]], [5], accent, { sides: 8 })
  m.ball([0, 61, -11.6], [2, 1.6, 2], BRASS, 6)

  const reach = (side: 1 | -1, hand: Vec) => {
    const shoulder: Vec = [side * 12, 58.4 + up, 0]
    const elbow = arm(m, side, shoulder, hand, 11.4, [5.2, 4.6, 3.6], FUR, FUR)
    m.tube([between(elbow, hand, 0.3), between(elbow, hand, 0.82)], [6, 4], GLOVE, { sides: 7 })
    band(m, elbow, hand, [0.28, 0.36], 6.2, WORN)
    fist(m, hand, GLOVE, 4.5)
  }
  const posed = (side: 1 | -1, calm: Vec) => handOf(pose, side, calm, side < 0 ? [-24, 47, 0] : [22, 68, 1])
  if (pose.limp > 0.5) {
    reach(-1, posed(-1, [-13.4, 45, 4]))
    reach(1, posed(1, [16.4, 45, 4]))
  } else {
    const calm: Vec = show ? [-18, 55 + up, 11] : arc > 0 ? [-11, 50 + up * 0.5, 15 - stride * 3] : [-15, 44 + up * 0.5, 7 - stride * 5]
    const hand = posed(-1, held ? cutAt(held.swing) : calm)
    if (held && held.kind !== 'torch') blade(m, hand, held)
    else torchIn(m, hand, held ? between([-0.2, 0.9, 0.5], [0.2, 0.1, 1], held.swing) : show ? [0.1, 1, 0.4] : arc > 0 ? [0.25, 0.5, 1] : [-0.1, 0.1, 1], show ? 0.5 + Math.sin(t * 31) * 0.3 : held ? held.swing : arc, sway)
    reach(-1, hand)
    const other = posed(1, candle || show ? [FIGURE_FLAME[0], FIGURE_FLAME[1] - 15.5, FIGURE_FLAME[2]] : [14.6, 45 + up * 0.5, 5 + stride * 5])
    if (candle || show) candleIn(m, other)
    reach(1, other)
  }
  m.within([0, 64 + up * 1.1, 0.8], [awake ? pose.head + 0.04 : -0.1, awake ? -gaze : 0, awake ? Math.sin(t * 1.2) * 0.04 + talk * Math.sin(t * 2.7) * 0.07 : 0.16], () => head(m, t, awake, mask, talk * (0.5 + 0.5 * Math.sin(t * 17))))
}

/** Strój psa z bliska: sierść na ramieniu i skórzana rękawica. */
export const WELDER_SKIN: { fur: Dye; tufts: Dye; glove: Dye; seam: Dye } = { fur: FUR, tufts: DARK_FUR, glove: GLOVE, seam: WORN }

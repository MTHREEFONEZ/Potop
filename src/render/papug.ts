import { HELD } from './armory.ts'
import { accentOf, arm, band, blade, candleIn, cutAt, FIGURE_FLAME, handOf, INK, SIDES } from './body.ts'
import type { Posed } from './figures.ts'
import { add, between, dye, flat, onFront, type Dye, type Model, type Ring, type Vec } from './model.ts'
import { hash2 } from './spray.ts'

// Papug: falista papużka w zbroi husarza, z pistoletem skałkowym zakończonym bagnetem.

const YELLOW = dye('#fff27a', '#f0c92e', '#a8761c')
const SKY = dye('#a6e4ff', '#4fa9e0', '#245a96')
const AZURE = dye('#5f9cf0', '#2a5cb8', '#152c66')
const WHITE = dye('#ffffff', '#dfe4ee', '#8f98b4')
const ASH = dye('#c6ccd8', '#868ea2', '#474c62')
const COAL = dye('#4c4a5c', '#25232f', '#100f17')
const CERE = dye('#8fb8ff', '#4a74d8', '#22387c')
const HORN = dye('#e8dca8', '#b39a5c', '#665030')
const SCALE = dye('#c2c4ca', '#85878f', '#4a4b55')
const TALON = dye('#6a6672', '#35323d', '#17151d')
const CRIMSON = dye('#e04a50', '#a51f30', '#5c0f20')
const GOLD = dye('#ffe58a', '#dba425', '#8a5a1c')
const FUR = dye('#a8794c', '#6b4629', '#3a2417')
const SPOT = flat('#2b190f')
const STEEL = dye('#f4f8fc', '#a6b2c2', '#525e74')
const LEATHER = dye('#a8693c', '#6d3f24', '#3b2016')
const GLINT = flat('#ffffff')
const MAW = flat('#3a0d16')
const TONGUE = flat('#c8606a')

const HEAD: readonly Ring[] = [
  { y: -1, rx: 4.6, rz: 4.6, z: 0.6 },
  { y: 3, rx: 7.2, rz: 7.2, z: 0.8 },
  { y: 9, rx: 8.4, rz: 8.4, z: 0.4 },
  { y: 14.6, rx: 7.6, rz: 7.8 },
  { y: 18.4, rx: 4.8, rz: 5, z: -0.4 },
]
const CUIRASS: readonly Ring[] = [
  { y: 43, rx: 8.8, rz: 7 },
  { y: 49, rx: 10.6, rz: 9 },
  { y: 56, rx: 12, rz: 9.8 },
  { y: 61, rx: 10.4, rz: 7.4 },
  { y: 64, rx: 5.8, rz: 5 },
]

/** Jedno pióro od nasady do czubka; `aside` mówi, w którą stronę jest szerokie. */
function feather(m: Model, root: Vec, tip: Vec, wide: number, aside: Vec, material: Dye, end?: Dye): void {
  const line = [0, 0.4, 0.8, 1].map((t) => between(root, tip, t))
  const reach = [0.5, 1, 0.85, 0.15].map((part) => part * wide)
  const edge = (way: number, from: number, to: number) => line.slice(from, to).map((p, i) => add(p, aside, reach[i + from] * way))
  if (!end) m.ribbon(edge(-1, 0, 4), edge(1, 0, 4), material)
  else {
    m.merged(() => {
      m.ribbon(edge(-1, 0, 3), edge(1, 0, 3), material)
      m.ribbon(edge(-1, 2, 4), edge(1, 2, 4), end)
    })
  }
}

/** Skrzydło husarskie: wygięta, okuta złotem rama, a na niej rząd orlich piór. */
function hussarWing(m: Model, side: 1 | -1, sway: number, accent: Dye): void {
  const frame: readonly Vec[] = [[side * 6, 36, -9], [side * 9, 56, -13], [side * 12.4, 76, -14.6], [side * 15 + sway * 0.3, 92, -11], [side * 15.6 + sway * 0.5, 101, -3.6], [side * 14.6 + sway * 0.5, 103, 3.4]]
  m.tube(frame, [1.7, 1.7, 1.6, 1.5, 1.3, 0.9], CRIMSON, { sides: 5 })
  for (const at of [0, 1, 2, 3, 4]) band(m, frame[at], frame[at + 1], [0.42, 0.58], 2.2, GOLD)
  m.ball(frame[5], [1.8, 1.8, 1.8], accent, 6)
  const count = m.detailed ? 15 : 9
  for (let i = 0; i < count; i++) {
    const t = 0.5 + (i / (count - 1)) * 4.4
    const step = Math.min(4, Math.floor(t))
    const root = between(frame[step], frame[step + 1], t - step)
    // Pióra stają w poprzek ramy: u dołu w tył, a na szczycie w górę.
    const turn = (i / (count - 1)) * 1.5
    const long = 12 + Math.sin((i / (count - 1)) * Math.PI) * 5
    const tip = add(root, [side * (2.4 + turn) + sway * 0.4, Math.sin(turn) * long, -Math.cos(turn) * long])
    feather(m, root, tip, 2.1, [0, Math.cos(turn) * 0.9, Math.sin(turn) * 0.9], i % 2 ? WHITE : COAL, i % 2 ? COAL : WHITE)
  }
}

/** Własne skrzydło widziane oczami lecącego Papuga: trzy warstwy piór od barku po lotki. */
export function flightWing(m: Model, side: 1 | -1, flap: number): void {
  const at = (out: number, back: number, lag: number): Vec => [side * (2.4 + Math.cos(flap * lag) * out), 1 + Math.sin(flap * lag) * out, back]
  m.tube([at(0, 0, 0), at(9, -3, 0.8), at(17, -5, 1)], [1.8, 1.5, 0.9], SKY, { sides: 6 })
  for (const [count, from, to, long, lift, dyes] of [[9, 4, 27, 13, 0, [AZURE, COAL]], [8, 3, 19, 8, 0.5, [SKY, AZURE]], [7, 2, 16, 4.4, 0.9, [WHITE, SKY]]] as const) {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1)
      const root = add(at(from + (to - from) * t * 0.72, -4 * t, 0.95), [0, lift, 0])
      const tip = add(at(from + (to - from) * t, long * (1 - t * 0.5) - t * 3, 0.85), [0, lift, 0])
      feather(m, root, tip, 1.5, [0.95, 0.1, 0.2], dyes[i % 2], i % 2 ? undefined : COAL)
    }
  }
}

/** Orla łapa zaciśnięta na czymś: trzy palce z przodu i jeden z tyłu, każdy ze szponem. */
function claw(m: Model, at: Vec, size: number): void {
  m.ball(at, [size * 0.95, size * 0.9, size * 0.95], SCALE, 6)
  for (const [i, up] of [0.7, 0, -0.7].entries()) {
    const knuckle = add(at, [size * (0.5 - i * 0.1), up * size, size * 1.05])
    const end = add(at, [-size * 0.55, up * size * 0.9, size * 1.15])
    m.tube([add(at, [size * 0.9, up * size, 0]), knuckle, end], [size * 0.34, size * 0.36, size * 0.3], SCALE, { sides: 5 })
    m.tube([end, add(end, [-size * 0.5, -size * 0.1, -size * 0.3])], [size * 0.28, 0.1], TALON, { sides: 4 })
  }
  m.tube([add(at, [-size * 0.5, 0, size * 0.5]), add(at, [0, size * 0.9, size]), add(at, [size * 0.5, size * 1.05, size * 0.8])], [size * 0.34, size * 0.3, 0.1], SCALE, { sides: 5 })
}

/** Ręka, która jest skrzydłem: pod ramieniem wisi rząd piór. `spread` 0–1 rozkłada je w wachlarz. */
function wingArm(m: Model, side: 1 | -1, shoulder: Vec, hand: Vec, spread: number, pinions: boolean): void {
  const elbow = arm(m, side, shoulder, hand, 11.4, [4.6, 3.8, 2.4], SKY, ASH)
  const lotki = m.detailed ? 9 : 6
  for (let i = 0; pinions && i < lotki; i++) {
    const t = i / (lotki - 1)
    const root = t < 0.45 ? between(shoulder, elbow, 0.35 + t * 1.4) : between(elbow, hand, ((t - 0.45) / 0.55) * 0.86)
    const long = 9 + t * 5 + spread * (9 + t * 7)
    const out = side * (1.4 + t * 3 + spread * t * 15)
    const tip = add(root, [out, -long * (1 - spread * t * 0.45), -3.6 - t * 2])
    feather(m, add(root, [0, 0, -1]), tip, 2.5, [0.9, 0.2, 0.3], i % 3 === 2 ? WHITE : i % 3 ? AZURE : SKY, t > 0.4 ? COAL : undefined)
  }
  for (let i = 0; i < 4; i++) {
    const root = add(between(shoulder, elbow, i * 0.26), [side * 1.6, 2, 2.4])
    feather(m, root, add(root, [side * 2, -7.4, 1.6]), 2.4, [0.8, 0, -0.6], i % 2 ? WHITE : SKY)
  }
  band(m, elbow, hand, [0.55, 0.72], 3.5, STEEL)
  band(m, elbow, hand, [0.72, 0.78], 3.8, GOLD)
}

/** Łeb papużki: żółta twarz, fale na karku, niebieskie policzki i mały, haczykowaty dziób. */
function head(m: Model, accent: Dye, { awake, beak, sway }: { awake: boolean; beak: number; sway: number }): void {
  const at = onFront(HEAD, 0.35)
  m.loft(HEAD, 9, YELLOW)
  // Potylica i policzki w czarno-białe fale.
  for (let i = 0; i < 7; i++) {
    const y = 1.4 + i * 2.1
    const wide = 7.4 + Math.sin(((i + 0.6) / 7) * Math.PI) * 1.9
    m.loft([{ y, rx: wide, rz: wide, z: -0.5 }, { y: y + 2.1, rx: wide + 0.2, rz: wide + 0.2, z: -0.5 }], 10, i % 2 ? COAL : WHITE, { gap: 1.25 })
  }
  for (const side of SIDES) {
    m.ball(add(at(side * 5, 5), [side * 0.2, 0, -0.8]), [2.2, 2, 1.4], AZURE, 7)
    for (const [x, y] of [[1.4, 1.2], [3.6, 2]]) m.ball(add(at(side * x, y), [0, 0, 0]), [0.9, 1.1, 0.6], COAL, 6)
    const spot = at(side * 4.4, 10.4)
    if (awake) {
      m.ball(add(spot, [side * 0.3, 0, -0.5]), [1.9, 2.1, 1.3], WHITE, 8)
      m.ball(add(spot, [side * 0.4, 0, 0.1]), [1.4, 1.6, 1.1], INK, 7)
      m.ball(add(spot, [side * 0.1, 0.8, 1]), [0.5, 0.5, 0.4], GLINT, 5)
    } else m.tube([add(spot, [-1.6, 0.2, 0.4]), add(spot, [0, -0.6, 0.6]), add(spot, [1.6, 0.2, 0.2])], [0.4], INK, { sides: 4 })
    m.ball(at(side * 1.3, 10.4), [1.5, 1.2, 1.1], CERE, 6)
  }
  // Dziób: górna połowa zagina się jak hak, dolna otwiera się do krzyku.
  m.tube([at(0, 10), add(at(0, 9), [0, 0, 2.6]), add(at(0, 6.4), [0, 0, 3.4]), add(at(0, 4.4), [0, 0, 2.2])], [[2.2, 1.5], [2, 1.8], [1.1, 1.2], 0.15], HORN, { sides: 6 })
  if (beak > 0.1) {
    m.ball(add(at(0, 6.2 - beak), [0, 0, 0.6]), [1.5, 1 + beak * 1.6, 0.9], MAW, 7)
    m.ball(add(at(0, 5.6 - beak), [0, 0, 1.4]), [0.8, 0.7, 0.9], TONGUE, 5)
  }
  m.tube([add(at(0, 6 - beak * 2), [0, 0, -0.4]), add(at(0, 5 - beak * 2.6), [0, 0, 1.4])], [[1.5, 0.9], 0.3], HORN, { sides: 5 })

  // Aksamitny kołpak z futrem, orłem na broszy i dwoma piórami.
  m.loft([{ y: 18, rx: 9, rz: 9.2 }, { y: 24, rx: 9.6, rz: 9.6, x: 0.6 }, { y: 28.6, rx: 7, rz: 7, x: 1.6 }, { y: 31, rx: 2, rz: 2, x: 2.4 }], 9, CRIMSON)
  m.loft([{ y: 13.6, rx: 8.6, rz: 8.8, folds: 0.06 }, { y: 17, rx: 10.8, rz: 11, folds: 0.06 }, { y: 20.6, rx: 9.8, rz: 10, folds: 0.06 }], 12, FUR)
  m.ball([-3.4, 22, 9.4], [3, 3.2, 1.4], GOLD, 8)
  m.ball([-3.4, 22, 10.6], [1.6, 2, 0.7], WHITE, 6)
  for (const way of SIDES) m.patch([[-3.4, 22.6, 11.2], [-3.4 + way * 2.2, 23.8, 10.8], [-3.4 + way * 2, 21.2, 10.9]], GLINT)
  feather(m, [-4.4, 24, 8.4], [-10 + sway, 43, -2], 2.8, [0.9, 0.3, 0], COAL, WHITE)
  feather(m, [-2.8, 24, 8.6], [-4 + sway * 1.2, 46, -4], 2.8, [0.9, 0.1, 0], WHITE, COAL)
  m.tube([[7.6, 19, 6.8], [9, 12 + sway * 0.4, 7.4]], [0.5], GOLD, { sides: 4 })
  m.tube([[9, 12 + sway * 0.4, 7.4], [9.2, 7.4 + sway * 0.4, 7.4]], [0.7, 1.4], accent, { sides: 5 })
}

export function buildPapug(m: Model, { look, stance, candle, gaze = 0, stride = 0, blade: held, carried, pose, aim = 0, kick = 0, flap = 0 }: Posed, t: number): void {
  const accent = accentOf(look)
  const awake = pose.shut <= 0.5
  const show = stance === 'show'
  const sunk = pose.crouch * 15 + pose.kneel * 11
  const hem = (y: number) => Math.max(y, sunk + 1.5 + (y - 21) * 0.4)
  const up = awake ? Math.sin(t * 2.8) * 0.8 : 0
  const sway = awake ? Math.sin(t * 1.6) * 1.2 : 0
  const beat = Math.sin(t * 24)
  // Ptak kręci głową krótkimi szarpnięciami i co chwilę coś zaćwierka.
  const tick = awake ? (hash2(Math.floor(t * 1.4), 231) - 0.5) * 0.5 : 0
  const chirp = flap > 0.2 ? 0.5 + 0.5 * beat : awake && hash2(Math.floor(t * 4), 232) > 0.86 ? 0.7 : 0.14

  // Nogi: bufiaste szarawary, a niżej łuskowate, ptasie łapy.
  for (const side of SIDES) {
    const step = stride * side
    const foot = Math.max(0, step) * 3.4
    const ankle: Vec = [side * 6.8, 4 + foot, step * 8 - pose.kneel * 7]
    const knee: Vec = [side * (6.6 + pose.crouch * 2.6), 23 + foot * 0.6 - sunk * 0.3, 1.2 + step * 5 + sunk * 0.75]
    m.tube([[side * 4, 40 - sunk, 0], between([side * 5, 40 - sunk, 0], knee, 0.55), knee], [4, 6.8, 4], CRIMSON, { sides: 7 })
    m.tube([knee, add(between(knee, ankle, 0.5), [0, 0, -1.4]), ankle], [2.6, 1.9, 2], SCALE, { sides: 6 })
    if (m.detailed) for (const part of [0.25, 0.5, 0.75]) band(m, knee, ankle, [part, part + 0.05], 2.5, TALON)
    for (const [turn, long] of [[-0.55, 8], [0, 9.4], [0.55, 8], [Math.PI, 5.4]] as const) {
      const way: Vec = [Math.sin(turn + side * 0.16), 0, Math.cos(turn + side * 0.16)]
      const toe = add([ankle[0], 1.5 + foot, ankle[2]], way, long)
      m.tube([add(ankle, [0, -1, 0]), add(between(ankle, toe, 0.5), [0, 0.6, 0]), toe], [1.9, 1.6, 1.3], SCALE, { sides: 5 })
      m.tube([toe, add(add(toe, way, 3.4), [0, -1.4, 0])], [1.2, 0.1], TALON, { sides: 4 })
    }
  }

  m.enter([0, -sunk, 0], [0, 0, 0])
  // Długi, błękitny ogon i szkarłatna delia zarzucona na plecy.
  for (const [x, low, material] of [[-3.4, 9, AZURE], [3.4, 9, AZURE], [0, 3, SKY]] as const) {
    feather(m, [x * 0.4, 41, -7], [x * 1.8 + sway, Math.max(low, sunk + 2), -25 - flap * 6], 3, [1, 0, 0], material, COAL)
  }
  const cloak = (y: number, rx: number, rz: number, x = 0): Ring => ({ y, rx, rz, x, z: -2.4, folds: 0.07 })
  m.loft([cloak(hem(15), 17.6, 14.6, sway), cloak(34, 14.6, 11.6, sway * 0.4), cloak(50, 13.4, 9.6), cloak(61 + up, 11.6, 7.4)], 12, CRIMSON, { gap: 1.15 })
  for (const side of SIDES) m.tube([[side * 15.6 + sway, hem(15.4), 3.4], [side * 13.2 + sway * 0.4, 34, 2.6], [side * 12.2, 50, 1.8]], [1], GOLD, { sides: 4 })

  m.hinge([0, 43, 0], [pose.pitch, 0, pose.roll])
  for (const side of SIDES) hussarWing(m, side, sway + flap * beat * 2, accent)
  // Blaszany fartuch z kilku zachodzących na siebie folg.
  for (let i = 0; i < 3; i++) {
    const y = 42 - i * 3.6
    m.loft([{ y: y - 4, rx: 11 + i * 0.9, rz: 9.2 + i * 0.9 }, { y, rx: 9.6 + i * 0.9, rz: 8 + i * 0.9 }], 10, i % 2 ? STEEL : ASH)
    if (m.detailed) m.loft([{ y: y - 4.3, rx: 11.3 + i * 0.9, rz: 9.5 + i * 0.9 }, { y: y - 3.5, rx: 11.2 + i * 0.9, rz: 9.4 + i * 0.9 }], 10, GOLD)
  }
  const chest = CUIRASS.map((ring) => (ring.y > 50 ? { ...ring, y: ring.y + up } : ring))
  const front = onFront(chest, 0.35)
  m.loft(chest, 10, STEEL)
  for (const side of SIDES) m.tube([front(side * 3, 62.4 + up), front(side * 7.4, 59 + up), front(side * 9.4, 53), front(side * 7, 46)], [0.8], GOLD, { sides: 4 })
  // Biały orzeł w koronie.
  m.ball(front(0, 54 + up), [1.7, 2.9, 0.8], WHITE, 7)
  for (const side of SIDES) {
    m.patch([front(side * 1, 56 + up), front(side * 4.6, 58 + up), front(side * 5.2, 54 + up), front(side * 3.6, 51.6 + up), front(side * 1, 53 + up)], GLINT)
    m.patch([front(side * 0.4, 51.4 + up), front(side * 2, 49.6 + up), front(0, 49.2 + up)], GLINT)
  }
  m.ball(front(0, 58 + up), [1, 1.1, 0.7], WHITE, 6)
  m.patch([front(-1.1, 59.2 + up), front(1.1, 59.2 + up), front(1.5, 60.8 + up), front(0, 60.1 + up), front(-1.5, 60.8 + up)], GOLD)

  // Szeroki pas z dwiema klamrami, a pod nim szarfa w kolorze gracza.
  m.ribbon([[3, 43, 9], [4.4 + sway * 0.5, 33, 12.4], [5 + sway, hem(23), 14]], [[8, 43, 7.6], [10 + sway * 0.5, 33, 10.6], [11 + sway, hem(22), 12]], accent)
  m.loft([{ y: 41.2, rx: 10.6, rz: 8.6 }, { y: 46.8, rx: 10.3, rz: 8.4 }], 10, LEATHER)
  m.loft([{ y: 46.4, rx: 10.9, rz: 8.9 }, { y: 48.4, rx: 10.6, rz: 8.8 }], 10, accent)
  m.ball([-2.6, 44, 8.8], [2.3, 2.3, 0.8], GOLD, 8)
  m.ball([-2.6, 44, 9.5], [1.2, 1.2, 0.5], LEATHER, 7)
  m.box([3.2, 44, 8.6], [3.8, 3.8, 1], GOLD)
  m.box([3.2, 44, 9.2], [2, 2, 0.6], LEATHER)
  // Rękojeść szabli u boku.
  m.tube([[11.4, 44, 2], [13.8, 49.6, 5]], [1.1], LEATHER, { sides: 5 })
  m.tube([[10.4, 45.6, 4.4], [13.2, 42.6, 1]], [0.9], GOLD, { sides: 4 })
  m.tube([[11.4, 44, 2], [14.4, 30, -6], [15, 17 + sunk * 0.5, -15]], [1.6, 1.5, 0.9], COAL, { sides: 5 })

  // Cętkowany, futrzany kołnierz spięty złotą klamrą z chwostami.
  m.loft([{ y: 58.6 + up, rx: 13.2, rz: 10.4, z: -1, folds: 0.05 }, { y: 62.6 + up, rx: 11.6, rz: 9.2, z: -1.2, folds: 0.05 }, { y: 66 + up, rx: 7, rz: 6.6, z: -1 }], 14, FUR, { gap: 0.42 })
  for (let i = 0; m.detailed && i < 12; i++) {
    const a = 0.62 + (i / 11) * 5
    m.ball([Math.sin(a) * 12.6, 60.8 + up + (i % 2) * 1.8, Math.cos(a) * 9.9 - 1], [1, 0.8, 1], SPOT, 5)
  }
  m.ball([0, 61.4 + up, 9], [2.5, 2.5, 1.2], GOLD, 8)
  m.ball([0, 61.4 + up, 10], [1.2, 1.2, 0.6], accent, 6)
  for (const side of SIDES) {
    m.tube([[side * 1, 60 + up, 9.4], [side * 2.2, 55, 10.6]], [0.45], GOLD, { sides: 4 })
    m.tube([[side * 2.2, 55, 10.6], [side * 2.6 + sway * 0.3, 50.6, 10.8]], [0.7, 1.5], side < 0 ? GOLD : CRIMSON, { sides: 5 })
  }

  // Skrzydła-ręce: w lewej łapie zawsze jest pistolet, w prawej świeca.
  const shoulder = (side: number): Vec => [side * 11.6, 58.4 + up, 0]
  const posed = (side: 1 | -1, calm: Vec) => handOf(pose, side, calm, side < 0 ? [-24, 47, 0] : [22, 68, 1])
  const reach = (side: 1 | -1, hand: Vec) => {
    wingArm(m, side, shoulder(side), hand, flap, pose.limp < 0.9)
    claw(m, hand, 3.3)
  }
  const spread = (side: 1 | -1, calm: Vec): Vec => between(calm, [side * (29 - Math.abs(beat) * 3), 60 + beat * 17, 1], flap)
  if (pose.limp > 0.5) {
    reach(-1, posed(-1, [-13.4, 45, 4]))
    reach(1, posed(1, [16.4, 45, 4]))
  } else {
    const ready: Vec = [-17.6, (show ? 60 : 51) + up, 9 - stride * 3]
    const aimed: Vec = [-6, 56 + kick * 6, 20 - kick * 6]
    const pistol = posed(-1, spread(-1, between(held ? cutAt(held.swing) : ready, aimed, aim)))
    if (flap < 0.5) {
      const worn = held?.kind ?? carried ?? 'pistol'
      const kind = worn === 'claws' ? 'pistol' : worn
      if (held && aim === 0) blade(m, pistol, held)
      else {
        const way = between([show ? -0.25 : -0.1, 1, 0.22], [0.12, -0.3 + kick * 0.9, 1], aim)
        m.along(pistol, way, [0.9, 0.3, 0.6], () => HELD[kind](m), 0.42)
      }
    }
    reach(-1, pistol)
    const hand = posed(1, spread(1, [FIGURE_FLAME[0], FIGURE_FLAME[1] - 15.5, FIGURE_FLAME[2]]))
    if ((candle || show) && flap < 0.3) candleIn(m, hand)
    reach(1, hand)
  }

  m.within([0, 65.4 + up * 1.1, 0.8], [awake ? pose.head - flap * 0.2 : -0.1, awake ? -gaze + tick : 0, awake ? tick * 0.5 : 0.14], () => head(m, accent, { awake, beak: chirp, sway }))
}

import type { Wielded } from '../game/reducer.ts'
import type { SpellKind } from '../game/types.ts'
import { between, dye, flat, type Dye, type Model, type Vec } from './model.ts'
import { pack, type Color } from './palette.ts'

// Broń i drobiazgi trzymane w rękach. Rękojeść jest w punkcie (0, 0, 0), a ostrze idzie w górę osi y.

const STEEL = dye('#ffffff', '#c3d2dd', '#76889b')
const RUSTY = dye('#d8cdb8', '#94877a', '#574a48')
const IRON = dye('#a9b0bd', '#6a6d7c', '#3b3b4c')
const GOLD = dye('#ffe58a', '#dba425', '#8a5a1c')
const HIDE = dye('#a86a4c', '#74443a', '#432630')
const WOOD = dye('#b57b48', '#7d4e30', '#4a2c26')
const SLIT = flat('#2b2436')

/** Szabla: zakrzywiona głownia, jelec i kabłąk osłaniający dłoń. */
export function sabre(m: Model): void {
  m.tube([[0, 3, 0], [0.4, 15, 0], [2.2, 27, 0], [5.4, 38, 0]], [[1.5, 0.5], [1.7, 0.5], [1.7, 0.45], [0.2, 0.2]], STEEL, { sides: 4 })
  m.tube([[-4, 3, 0], [4, 3.4, 0]], [[0.9, 0.9]], GOLD, { sides: 4 })
  m.tube([[4, 3.4, 0], [4.6, -1, 0], [2, -5, 0]], [0.6], GOLD, { sides: 4 })
  m.tube([[0, 3, 0], [0, -5.4, 0]], [1.2], HIDE, { sides: 5 })
}

/** Stary, prosty miecz szkieleta. */
export function broadsword(m: Model): void {
  m.tube([[0, 5, 0], [0, 38, 0], [0, 46, 0]], [[2.7, 0.7], [2.2, 0.6], [0.2, 0.2]], RUSTY, { sides: 4 })
  m.ribbon([[-0.6, 6, 0.8], [-0.4, 30, 0.7]], [[0.6, 6, 0.8], [0.4, 30, 0.7]], SLIT)
  m.tube([[-7.6, 5, 0], [7.6, 5, 0]], [1.3], IRON, { sides: 4 })
  m.tube([[0, 5, 0], [0, -6, 0]], [1.3], HIDE, { sides: 5 })
  m.ball([0, -7.4, 0], [2, 2, 2], GOLD, 5)
}

/** Topór na długim drzewcu: z jednej strony szeroki półksiężyc, z drugiej kolec. */
export function battleAxe(m: Model): void {
  m.tube([[0, -28, 0], [0, 40, 0]], [1.5], WOOD, { sides: 5 })
  for (const y of [-6, -2.4, 1.2]) m.tube([[0, y, 0], [0, y + 1.6, 0]], [1.9], HIDE, { sides: 5 })
  m.box([0, 32, 0], [4.4, 12, 4], IRON)
  m.merged(() => {
    m.tube([[-1.6, 32, 0], [-8, 32, 0]], [[4.4, 1.6], [7, 1]], IRON, { sides: 4 })
    m.tube([[-8, 32, 0], [-12.4, 32, 0]], [[7.4, 1], [12, 0.2]], IRON, { sides: 4 })
  })
  m.ribbon([[-9.8, 21.6, 0.7], [-12.2, 26, 0.5], [-13.2, 32, 0.4], [-12.2, 38, 0.5], [-9.8, 42.4, 0.7]], [[-9.6, 22.6, 0.9], [-10, 27, 0.9], [-10.4, 32, 0.9], [-10, 37, 0.9], [-9.6, 41.4, 0.9]], STEEL)
  m.tube([[1.6, 32, 0], [9.4, 33, 0]], [2.2, 0.2], IRON, { sides: 4 })
  m.tube([[0, 38, 0], [0, 45, 0]], [1.6, 0.2], IRON, { sides: 4 })
}

export function dagger(m: Model): void {
  m.tube([[0, 2.6, 0], [0, 14, 0], [0, 20, 0]], [[2, 0.6], [1.5, 0.5], [0.2, 0.2]], STEEL, { sides: 4 })
  m.tube([[-3.6, 2.4, 0], [3.6, 2.4, 0]], [0.9], GOLD, { sides: 4 })
  m.tube([[0, 2.4, 0], [0, -4, 0]], [1.1], HIDE, { sides: 5 })
}

/** Pęk kluczy: ciężkie kółko, a z niego zwisają klucze. Oś y idzie przeciwnie do ich ciężaru. */
export function keyRing(m: Model): void {
  const around = Array.from({ length: 8 }, (_, i): Vec => [Math.sin(i * 0.785) * 6, -6 + Math.cos(i * 0.785) * 6, 0])
  m.tube(around, [1.1], IRON, { sides: 4, closed: true, front: [0, 0, 1] })
  for (const [i, turn] of [-0.62, -0.2, 0.24, 0.66].entries()) {
    const long = 12 + (i % 2) * 3
    m.within([Math.sin(turn) * 6, -6 - Math.cos(turn) * 6, (i % 2 ? 1 : -1) * 0.8], [0.1 - i * 0.12, i * 0.9, turn], () => {
      m.merged(() => {
        m.tube([[0, 0.6, 0], [0, -long, 0]], [1], GOLD, { sides: 4 })
        m.box([1.9, -long + 1, 0], [3.4, 1.8, 1.2], GOLD)
        m.box([1.6, -long + 4.4, 0], [2.8, 1.6, 1.2], GOLD)
      })
      m.ball([0, -1, 0], [2.2, 2.4, 1.1], GOLD, 5)
    })
  }
}

// ---------- Broń i klucz z bliska: w dłoni gracza, na podłodze i w locie ----------

const PAPER = dye('#ecd3a0', '#b98f5c', '#6d4a30')
const RIBBON = dye('#d9434d', '#96202f', '#4f101f')
const EDGE = dye('#ffffff', '#d5e2ea', '#8b9db0')
const WORN = dye('#d9cbb4', '#a08f7c', '#5f4f48')

/** Zwoje różnią się wstążką i żarzącą się pieczęcią. */
const SEALS: Record<SpellKind, { ribbon: Dye; seal: Dye; shine: Color }> = {
  pain: { ribbon: RIBBON, seal: { tones: ['#96202f', '#d9434d', '#ff6a55', '#ffb0a0'].map(pack), glows: true }, shine: pack('#ff6a55') },
  death: { ribbon: dye('#8a55c9', '#4c2580', '#251040'), seal: { tones: ['#5a2b9c', '#8f4fd6', '#c48bff', '#efdcff'].map(pack), glows: true }, shine: pack('#a968f0') },
  healing: { ribbon: dye('#4fc07a', '#1f7a48', '#0f3d2a'), seal: { tones: ['#1f7a48', '#37b36a', '#7df09a', '#e2ffd6'].map(pack), glows: true }, shine: pack('#5fe08c') },
}

/** Zwinięty pergamin przewiązany wstążką, z żarzącą się pieczęcią. */
const scroll = (kind: SpellKind) => (m: Model): void => {
  const { ribbon, seal, shine } = SEALS[kind]
  m.tube([[-10, 0, 0], [10, 0, 0]], [3.2], PAPER, { sides: 7 })
  for (const x of [-10, 10]) m.tube([[x * 0.94, 0, 0], [x * 1.1, 0, 0]], [3.8], PAPER, { sides: 7 })
  m.tube([[-1.4, 0, 0], [1.4, 0, 0]], [3.8], ribbon, { sides: 7 })
  m.ribbon([[-1, -3, 2.4], [-2.4, -8, 3]], [[1, -3, 2.4], [0, -7, 3]], ribbon)
  m.ball([0, 0, 3.6], [2.4, 2.4, 1.2], seal, 6)
  m.shine([0, 0, 4], 7, shine)
}

/** Głownia o przekroju rombu: grań pośrodku dzieli ją na jasną i ciemną płaszczyznę. Każdy przekrój to [y, pół szerokości, pół grubości]. */
function taper(m: Model, cuts: readonly Vec[], material: Dye): void {
  const line = (x: number, z: number) => cuts.map(([y, wide, thick]): Vec => [x * wide, y, z * thick])
  m.merged(() => {
    for (const z of [1, -1]) {
      m.ribbon(line(-1, 0), line(0, z), material)
      m.ribbon(line(0, z), line(1, 0), material)
    }
  })
}

/** Żeleźce topora: grube przy drzewcu, a na końcu ostre – skosy łapią światło inaczej niż środek. */
function axeHead(m: Model): void {
  m.box([0, 56, 0], [8, 18, 8], IRON)
  m.tube([[3, 57, 0], [13, 59, 0]], [3.8, 0.3], IRON, { sides: 4 })
  const back: Vec[] = [[-3, 47.5, 3], [-3, 53, 3.6], [-3, 59, 3.6], [-3, 64.5, 3]]
  const bevel: Vec[] = [[-14, 39, 1.8], [-17, 50, 2.2], [-17, 62, 2.2], [-14, 73, 1.8]]
  const edge: Vec[] = [[-17.5, 34.5, 0], [-23, 48, 0], [-23, 64, 0], [-17.5, 77.5, 0]]
  const behind = (line: readonly Vec[]) => line.map(([x, y, z]): Vec => [x, y, -z])
  m.merged(() => {
    m.ribbon(bevel, back, IRON)
    m.ribbon(behind(bevel), behind(back), IRON)
    for (const end of [0, 3]) m.patch([back[end], bevel[end], behind(bevel)[end], behind(back)[end]], IRON)
  })
  m.merged(() => {
    m.ribbon(edge, bevel, EDGE)
    m.ribbon(edge, behind(bevel), EDGE)
  })
}

/** Rękojeść owinięta rzemieniem. */
function handle(m: Model, from: number, to: number, radius: number, material: Dye): void {
  const turns = 6
  const points = Array.from({ length: turns * 2 + 1 }, (_, i): Vec => [0, from + ((to - from) * i) / (turns * 2), 0])
  m.tube(points, points.map((_, i) => radius * (i % 2 ? 1.12 : 0.94)), material, { sides: 6 })
}

const POLE = dye('#b04a3c', '#74241f', '#3c1014')
const PENNON = dye('#ffffff', '#dfe0e6', '#9297ac')
const BARREL = dye('#e6edf4', '#8a95a6', '#3f4757')
const STOCK = dye('#c98a50', '#87502c', '#472616')
const FLINT = flat('#3b3a46')

/** Pistolet skałkowy: lufa idzie w górę osi y, a złota głowica kolby jest u dołu. */
function pistol(m: Model): void {
  m.tube([[0, 12, 0], [1, 2, -0.4], [2.6, -8, -1], [4.6, -15, -1.6]], [3.2, 2.9, 2.9, 3.6], STOCK, { sides: 7 })
  m.ball([5, -17, -1.8], [4.4, 3.4, 4.2], GOLD, 8)
  m.tube([[0.4, 10, 0], [0, 44, 0]], [[3, 3.2], [2.3, 2.5]], STOCK, { sides: 6 })
  m.tube([[-1.4, 10, 1.4], [-1.2, 51, 1.2]], [2.7, 2.2], BARREL, { sides: 8 })
  for (const y of [20, 34]) m.tube([[-0.6, y, 0.6], [-0.6, y + 2.4, 0.6]], [3.7], GOLD, { sides: 8 })
  m.tube([[-1.2, 49.4, 1.2], [-1.2, 51.6, 1.2]], [2.9], BARREL, { sides: 8 })
  m.tube([[-1.2, 51.4, 1.2], [-1.2, 51.8, 1.2]], [1.5], FLINT, { sides: 6 })
  // Zamek z kurkiem trzymającym krzemień, a pod nim kabłąk spustu.
  m.box([-1, 13, 3.6], [3.6, 9, 1.4], EDGE)
  m.tube([[-1, 10, 4.4], [-3.4, 13, 5.4], [-2.6, 17.4, 5]], [1.3, 1.1, 1.3], EDGE, { sides: 5 })
  m.ball([-2.4, 18.6, 5], [1.3, 1.1, 1.3], FLINT, 5)
  m.tube([[2.6, 14, 0], [7, 11, 0], [6.4, 5.4, 0], [2.4, 4, 0]], [0.8], GOLD, { sides: 4 })
}

/** Obejma, która trzyma ostrze na lufie. */
function collar(m: Model, y: number): void {
  m.tube([[-1, y, 1], [-1, y + 5, 1]], [4], IRON, { sides: 8 })
}

const POLE_TIP = dye('#f0b070', '#a8683a', '#58311c')
const SPARK: Dye = { tones: ['#7ab8ff', '#bfe2ff', '#ffffff', '#ffffff'].map(pack), glows: true }
const SPARK_LIGHT = pack('#9fd4ff')
const SEAM: Dye = { tones: ['#c2410c', '#ff7a1a', '#ffc24a', '#fff2b0'].map(pack), glows: true }

/** Szeroka głownia ze zgrzanych żeleźców: po bokach sterczą zęby, a środkiem biegnie żarzący się szew. */
function wreckerBlade(m: Model, size = 1): void {
  const s = (v: number) => v * size
  taper(m, [[s(12), s(8), s(4.4)], [s(40), s(9.6), s(4)], [s(70), s(8.6), s(3.4)], [s(94), s(0.3), s(0.3)]], EDGE)
  for (const side of [-1, 1]) {
    for (const [y, far, tall] of [[24, 9, 9], [43, 11, 11], [63, 8, 9]]) {
      m.ribbon([[side * s(7), s(y - tall * 0.5), s(1.6)], [side * s(7), s(y + tall * 0.6), s(1.6)]], [[side * s(7 + far * 0.5), s(y - 1), 0], [side * s(7 + far), s(y + tall * 0.9), 0]], IRON)
      m.ribbon([[side * s(7), s(y - tall * 0.5), s(-1.6)], [side * s(7), s(y + tall * 0.6), s(-1.6)]], [[side * s(7 + far * 0.5), s(y - 1), 0], [side * s(7 + far), s(y + tall * 0.9), 0]], IRON)
    }
  }
  // Ściegi spawu z obu stron.
  for (let i = 0; i < 13; i++) {
    const [x, y] = [Math.sin(i * 1.9) * 2.4, 16 + i * 5]
    for (const z of [1, -1]) m.ball([s(x), s(y), z * s(4.2)], [s(1.7), s(1.9), s(0.9)], SEAM, 5)
  }
  m.shine([0, s(46), s(4)], s(8), pack('#ff8a2a'))
}

/** Rzeczy w skali dłoni; punkt (0, 0, 0) to miejsce, w którym trzyma je pięść. */
export const HELD: Record<Exclude<Wielded, 'claws'> | SpellKind | 'key', (m: Model) => void> = {
  pistol(m) {
    pistol(m)
    collar(m, 44)
    m.within([2.6, 0, 1], [0, 0.5, 0], () => taper(m, [[47, 2.6, 1.9], [68, 2, 1.5], [77, 0.2, 0.2]], EDGE))
  },
  // Dwa sztylety po bokach bagnetu: z lufy wyrastają trzy ostrza.
  'pistol-daggers'(m) {
    HELD.pistol(m)
    for (const side of [-1, 1]) {
      m.within([side * 5.4, 36, 1], [0, 0.4, side * -0.2], () => {
        m.tube([[-4, 9, 0], [4, 9, 0]], [1.4], GOLD, { sides: 5 })
        taper(m, [[9, 3, 2.2], [32, 2.4, 1.8], [42, 0.2, 0.2]], EDGE)
      })
    }
  },
  // Miecz zamiast bagnetu.
  'pistol-sword'(m) {
    pistol(m)
    collar(m, 38)
    collar(m, 46)
    m.within([3, 0, 1], [0, 0.4, 0], () => {
      m.tube([[-9, 47, 0], [9, 47, 0]], [1.8], GOLD, { sides: 6 })
      taper(m, [[47, 4.6, 3.3], [86, 3.8, 2.7], [99, 0.2, 0.2]], EDGE)
    })
  },
  // Żeleźce topora na lufie, a przed nim bagnet.
  'pistol-axe'(m) {
    HELD.pistol(m)
    m.within([-1, -14, 1], [0, 0.2, 0], () => axeHead(m))
  },
  knife(m) {
    taper(m, [[8, 2.9, 2], [28, 2.5, 1.7], [37, 0.2, 0.2]], WORN)
    m.box([0, 7.6, 0], [9, 2.4, 4.6], IRON)
    handle(m, 6, -10, 2.4, WOOD)
  },
  // Lanca w biało-czerwone pasy, ze stalowym grotem; pięść trzyma ją bliżej końca.
  lance(m) {
    m.tube([[0, -46, 0], [0, 20, 0], [0, 104, 0]], [3, 3.2, 2.2], POLE, { sides: 7 })
    for (let i = 0; i < 7; i++) m.within([0, 62 + i * 6, 0], [0, 0, 0.5], () => m.tube([[0, 0, 0], [0, 2.8, 0]], [3.3 - i * 0.06], PENNON, { sides: 7 }))
    for (const y of [-9, -3, 3]) m.tube([[0, y, 0], [0, y + 3.4, 0]], [3.7], HIDE, { sides: 7 })
    m.tube([[0, 102, 0], [0, 107, 0]], [3.4], GOLD, { sides: 7 })
    m.ball([0, -47, 0], [3.8, 3.4, 3.8], GOLD, 7)
    taper(m, [[106, 2.6, 2.4], [113, 6, 2.6], [140, 0.2, 0.2]], EDGE)
  },
  // Kilof: dwa zakrzywione kolce na długim trzonku.
  pick(m) {
    m.tube([[0, -30, 0], [0, 20, 0], [0, 66, 0]], [2.6, 2.8, 3], WOOD, { sides: 7 })
    for (const y of [-9, -2, 5]) m.tube([[0, y, 0], [0, y + 3, 0]], [3.4], HIDE, { sides: 6 })
    m.box([0, 62, 0], [7, 9, 7], IRON)
    for (const side of [-1, 1]) m.tube([[side * 2, 63, 0], [side * 15, 61, 0], [side * 29, 50, 0]], [[3.2, 3], [2.8, 2.4], 0.3], side < 0 ? EDGE : IRON, { sides: 5 })
  },
  // Spawarka: czarna rękojeść, wygięta mosiężna rurka i dysza, w której tli się łuk.
  torch(m) {
    m.tube([[0, -14, 0], [0, 4, 0], [0, 14, 0]], [3.2, 3.6, 3], FLINT, { sides: 7 })
    for (const y of [-8, -2, 4]) m.tube([[0, y, 0], [0, y + 2, 0]], [4], IRON, { sides: 7 })
    m.tube([[3.4, 6, 0], [5.6, 2, 0], [4, -3, 0]], [0.9], RIBBON, { sides: 4 })
    m.tube([[0, 13, 0], [0.6, 22, 0], [3, 29, 0], [7, 34, 0]], [2], GOLD, { sides: 7 })
    m.tube([[6, 33, 0], [11, 38, 0]], [3.2, 2.4], POLE_TIP, { sides: 7 })
    m.ball([12, 39, 0], [1.7, 1.7, 1.7], SPARK, 6)
    m.shine([12, 39, 0], 9, SPARK_LIGHT)
  },
  // Miecz rozpierdolu: dwa topory zgrzane w jedno poszarpane ostrze; szwy jeszcze się żarzą.
  wrecker(m) {
    wreckerBlade(m)
    m.tube([[-17, 10, 0], [0, 11.6, 0], [17, 10, 0]], [2.4, 3.6, 2.4], IRON, { sides: 6 })
    for (const side of [-1, 1]) m.tube([[side * 16, 10, 0], [side * 22, 17, 0]], [2.6, 0.2], EDGE, { sides: 5 })
    handle(m, 9.4, -15, 3, HIDE)
    m.ball([0, -18, 0], [4.6, 4.4, 4.6], IRON)
    m.ball([0, -18, 3.4], [1.9, 1.9, 1.9], SEAM, 6)
  },
  'pistol-wrecker'(m) {
    pistol(m)
    collar(m, 38)
    collar(m, 46)
    m.within([2, 30, 1], [0, 0.3, 0], () => wreckerBlade(m, 0.8))
  },
  daggers(m) {
    taper(m, [[9, 3.6, 2.6], [38, 2.9, 2.1], [52, 0.2, 0.2]], EDGE)
    m.tube([[-8.6, 9.8, 0], [0, 8.2, 0], [8.6, 9.8, 0]], [1.4, 2, 1.4], GOLD, { sides: 6 })
    handle(m, 7.4, -10, 2.4, HIDE)
    m.ball([0, -11.8, 0], [3.4, 3, 3.4], GOLD)
  },
  sword(m) {
    taper(m, [[11, 5.2, 3.7], [68, 4.2, 3], [83, 0.2, 0.2]], EDGE)
    m.tube([[-14, 11.6, 0], [0, 10.4, 0], [14, 11.6, 0]], [1.7, 2.5, 1.7], IRON, { sides: 6 })
    for (const x of [-14, 14]) m.ball([x, 11.8, 0], [2.8, 2.8, 2.8], GOLD)
    handle(m, 9.4, -12, 2.6, HIDE)
    m.ball([0, -14.4, 0], [4, 3.8, 4], GOLD)
  },
  axe(m) {
    m.tube([[0, 71, 0], [0, 20, 0], [0, -24, 0]], [2.5, 2.7, 3], WOOD, { sides: 6 })
    for (const y of [-7, 0, 7]) m.tube([[0, y - 2.4, 0], [0, y + 2.4, 0]], [3.3], HIDE, { sides: 6 })
    axeHead(m)
  },
  key(m) {
    const bow = Array.from({ length: 10 }, (_, i): Vec => [-6 + Math.cos(i * 0.628) * 3.6, Math.sin(i * 0.628) * 3.6, 0])
    m.tube(bow, [1.25], GOLD, { sides: 5, closed: true })
    m.merged(() => {
      m.tube([[-2.6, 0, 0], [10, 0, 0]], [1.15], GOLD, { sides: 6 })
      m.box([9, -2.4, 0], [1.9, 4.4, 1.7], GOLD)
      m.box([5.7, -1.9, 0], [1.9, 3.4, 1.7], GOLD)
    })
    m.tube([[-2.2, 0, 0], [-0.8, 0, 0]], [2], GOLD, { sides: 6 })
  },
  pain: scroll('pain'),
  death: scroll('death'),
  healing: scroll('healing'),
}

// ---------- Kamienie Szamanki ----------

/** Blask, którego ciemność nie gasi. */
export const SHINE = pack('#ffe27a')
const LUMEN: Dye = { tones: ['#d9962e', '#fbc94a', '#fff0a0', '#ffffff'].map(pack), glows: true }

/** Kamień pełen światła, uwiązany na sznurku od `top` do `end`. */
export function stone(m: Model, top: Vec, end: Vec, size: number): void {
  if (m.detailed) m.tube([top, between(top, end, 0.55), end], [0.4], HIDE, { sides: 4 })
  const [x, y, z] = end
  m.loft([{ y: y - size * 2.7, rx: size * 0.15, rz: size * 0.15, x, z }, { y: y - size, rx: size, rz: size, x, z }, { y: y + size * 0.2, rx: size * 0.45, rz: size * 0.45, x, z }], 5, LUMEN)
  m.shine([x, y - size, z + size], size * (m.detailed ? 3.4 : 2.2), SHINE)
}

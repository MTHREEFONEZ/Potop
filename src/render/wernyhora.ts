import { HELD } from './armory.ts'
import { accentOf, arm, band, blade, candleIn, cutAt, FIGURE_FLAME, fist, handOf, INK, SIDES } from './body.ts'
import type { Posed } from './figures.ts'
import { add, between, dye, flat, FRINGE, Model, onFront, SKETCH_FPS, type Dye, type Lens, type Placement, type RenderOptions, type Ring, type Vec } from './model.ts'
import { hash2, type Surface } from './spray.ts'

// Wernyhora: rycerz w pełnej płycie, z orłem na piersi i na szkarłatnym płaszczu. Jego wierzchowiec,
// zeberopodobny, to zeberka wielka jak koń, w skórzanej uprzęży z tarczą na piersi.

const STEEL = dye('#f4f8fc', '#a6b2c2', '#525e74')
const DARK_STEEL = dye('#b6c0ce', '#6d788a', '#343c4e')
const MAIL = dye('#8f96a6', '#565c6c', '#2a2e3a')
const CRIMSON = dye('#d8404a', '#9c1c2c', '#530c1b')
const WHITE = dye('#ffffff', '#e2e5ec', '#969db4')
const CREAM = dye('#fbf0d8', '#d9c8a6', '#927d60')
const GOLD = dye('#ffe58a', '#dba425', '#8a5a1c')
const LEATHER = dye('#a8693c', '#6d3f24', '#3b2016')
const PLUME = dye('#f0525c', '#b31f30', '#5f0d1c')
const EAGLE = flat('#ffffff')
const HORN = dye('#f2e2b6', '#b99660', '#64472c')

const ASH = dye('#c9ccd6', '#8d909e', '#4e505e')
const BELLY = dye('#fff8ea', '#e4d6bf', '#a2917c')
const COAL = dye('#47444f', '#1f1c26', '#0d0b12')
const RUST = dye('#d98a4c', '#9c4f26', '#552714')
const CHEEK = dye('#ffb057', '#e07a22', '#8f4311')
const BEAK = dye('#ff9a4a', '#ee4f1c', '#9a2410')
const DUN = dye('#a8977f', '#6f6051', '#3b322d')
const SHIN = dye('#f6b7a4', '#cf7f6c', '#80443c')
const IRIS = flat('#c41f22')
const GLINT = flat('#ffffff')

const CHEST: readonly Ring[] = [
  { y: 43, rx: 9, rz: 7.2 },
  { y: 49, rx: 10.6, rz: 8.6 },
  { y: 56, rx: 12.2, rz: 9.4 },
  { y: 61, rx: 10.8, rz: 7.4 },
  { y: 64, rx: 6, rz: 5.2 },
]
const HELM: readonly Ring[] = [
  { y: -1, rx: 5.6, rz: 6, z: 0.6 },
  { y: 3, rx: 7.2, rz: 8, z: 1.2 },
  { y: 9, rx: 8, rz: 8.8, z: 0.8 },
  { y: 14.4, rx: 7.6, rz: 8.2, z: 0.2 },
  { y: 18.6, rx: 5, rz: 5.6, z: -0.4 },
  { y: 20.6, rx: 1.2, rz: 1.4, z: -0.6 },
]

/** Na tyle jednostek siodło podnosi jeźdźca i o tyle cofa go względem środka ptaka. */
export const SADDLE = { up: 17, back: -5 } as const

/** Biały orzeł z rozpostartymi skrzydłami; `at` przenosi punkt tarczy na powierzchnię. */
function eagle(m: Model, at: (x: number, y: number) => Vec, size: number): void {
  const p = (x: number, y: number) => at(x * size, y * size)
  m.patch([p(-0.9, 2), p(0.9, 2), p(1.1, -1), p(0, -2.6), p(-1.1, -1)], EAGLE)
  for (const side of SIDES) {
    m.patch([p(side * 0.7, 1.6), p(side * 3.6, 3.4), p(side * 4.4, 1.2), p(side * 3.9, -1.2), p(side * 0.8, -0.4)], EAGLE)
    m.patch([p(side * 0.4, -2), p(side * 2.3, -3.6), p(side * 1, -3.9)], EAGLE)
  }
  m.patch([p(-0.7, 2), p(0.7, 2), p(0.8, 3.6), p(-1.4, 3.3)], EAGLE)
  m.patch([p(-0.9, 3.8), p(0.9, 3.8), p(1.1, 5), p(0, 4.5), p(-1.1, 5)], GOLD)
}

/** Wąska flaga pióra z pasami. */
function vane(m: Model, root: Vec, tip: Vec, wide: number, aside: Vec, base: Dye, bars: Dye, count: number): void {
  const edge = (t: number, way: number) => add(between(root, tip, t), aside, way * wide * (t < 0.15 ? 0.55 : t > 0.9 ? 0.4 : 1))
  for (let i = 0; i < count; i++) {
    const [a, b] = [i / count, (i + 1) / count]
    m.ribbon([edge(a, -1), edge(b, -1)], [edge(a, 1), edge(b, 1)], i % 2 ? bars : base)
  }
}

export interface Steed {
  /** Wymach nóg w biegu, od −1 do 1. */
  stride: number
  /** 0–1: skrzydła rozpostarte, dziób szeroko otwarty. */
  flap?: number
  cry?: number
  /** Skłon łba: dodatnio w dół. */
  bow?: number
  /** Czy pod siodłem, w uprzęży. */
  saddled?: boolean
  /** 0–1: staje dęba. */
  rear?: number
}

/** Zeberopodobny, zwrócony łbem w stronę osi z. Stoi na ziemi, a grzbiet ma na wysokości pasa człowieka. */
export function buildSteed(m: Model, { stride, flap = 0, cry = 0, bow = 0, saddled = true, rear = 0 }: Steed, t: number): void {
  const breath = Math.sin(t * 2.6) * 0.5
  const sway = Math.sin(t * 1.9) * 0.8
  const beat = Math.sin(t * 26)
  const tick = (hash2(Math.floor(t * 1.7), 311) - 0.5) * 0.35

  // Nogi: pierzaste udo, łuskowaty skok i cztery palce ze szponami.
  for (const side of SIDES) {
    const step = stride * side
    const lift = Math.max(0, step) * 6 + rear * (side > 0 ? 15 : 0)
    const foot: Vec = [side * 9.4, 2 + lift, 1 + step * 15 + rear * (side > 0 ? 13 : 0)]
    const heel: Vec = [side * 9.6, 17 + lift * 0.7, -6 + step * 9]
    const knee: Vec = [side * 9.4, 24 + lift * 0.5, 3 + step * 6]
    m.tube([[side * 7, 33, -2], knee], [9, 5.4], BELLY, { sides: 7 })
    m.tube([knee, heel], [4.6, 2.7], BELLY, { sides: 6 })
    m.tube([heel, between(heel, foot, 0.5), foot], [2.8, 2.3, 2.7], SHIN, { sides: 6 })
    if (m.detailed) for (const part of [0.2, 0.42, 0.64, 0.86]) band(m, heel, foot, [part, part + 0.06], 3, SHIN)
    for (const [turn, long] of [[-0.6, 8.6], [0, 10.6], [0.6, 8.6], [Math.PI, 6.4]] as const) {
      const way: Vec = [Math.sin(turn + side * 0.14), 0, Math.cos(turn + side * 0.14)]
      const toe = add([foot[0], 1.6 + lift, foot[2]], way, long)
      m.tube([foot, add(between(foot, toe, 0.5), [0, 1, 0]), toe], [2.5, 2.2, 1.7], SHIN, { sides: 5 })
      m.tube([toe, add(add(toe, way, 3.8), [0, -1.5, 0])], [1.5, 0.1], COAL, { sides: 4 })
    }
  }

  m.hinge([0, 30, -6], [rear * -0.6, 0, sway * 0.01])
  // Ogon: czarno-białe sterówki.
  for (const x of [-4.4, 0, 4.4]) vane(m, [x * 0.6, 40, -24], [x * 1.9 + sway, 33 - Math.abs(x) * 0.4, -52], 3, [1, 0.12, 0], COAL, WHITE, 7)
  // Tułów: kremowy brzuch, a na nim popielaty grzbiet.
  m.tube([[0, 37, -27], [0, 36 + breath * 0.3, -14], [0, 36 + breath, 2], [0, 40 + breath, 15], [0, 46, 22]], [[5, 5], [13, 13], [16.4, 15.6], [14.4, 14.4], [9, 9]], BELLY, { sides: 12 })
  m.tube([[0, 42, -26], [0, 44 + breath * 0.3, -12], [0, 44.6 + breath, 2], [0, 48 + breath, 13]], [[5, 3.4], [12.4, 8], [14.4, 9.4], [12.4, 8]], DUN, { sides: 10 })
  // Kasztanowe boki w białe grochy.
  for (const side of SIDES) {
    m.ball([side * 12.4, 35, -5], [5.2, 9.6, 12.6], RUST, 9)
    for (const [y, z] of [[41, -11], [41, -4], [40, 3], [35, -13], [35, -7], [34, 0], [29, -10], [29, -3]]) m.ball([side * (17 - Math.abs(y - 35) * 0.22 - Math.abs(z + 5) * 0.1), y, z], [0.9, 1.5, 1.6], WHITE, 6)
    // Złożone skrzydło, a w furii rozpostarte na cały korytarz.
    const root: Vec = [side * 11, 47, 6]
    for (let i = 0; i < 7; i++) {
      const u = i / 6
      const folded: Vec = [side * (15.4 - u * 2), 45 - u * 9, -24 - (1 - u) * 9]
      const spread: Vec = [side * (22 + u * 22), 52 + beat * (6 + u * 10) + u * 4, 8 - u * 22]
      const end = between(folded, spread, flap)
      vane(m, add(root, [0, -u * 4 * (1 - flap), -u * 3]), end, 3, [0, 0.8 - flap * 0.5, 0.3 + flap * 0.6], DUN, i % 2 ? COAL : DUN, 5)
    }
    m.ball([side * 12.2, 46.4, 4], [4.4, 5.2, 7], ASH, 7)
  }
  // Pręgowane gardło: czarne i białe obręcze.
  const neck: readonly Vec[] = [[0, 45, 17], [0, 52, 22], [0, 59, 25.4]]
  m.tube(neck, [13, 11.4, 10], ASH, { sides: 10 })
  const rings = m.detailed ? 9 : 5
  for (let i = 0; i < rings; i++) {
    const u = (i / rings) * 2
    const k = Math.min(1, Math.floor(u))
    const a = between(neck[k], neck[k + 1], u - k)
    const way = between([0, 1, 0.66], [0, 1, 0.5], u / 2)
    m.tube([add(a, [0, 0, 0.5]), add(a, way, 1.25)], [13.4 - u * 1.6], i % 2 ? WHITE : COAL, { sides: 10 })
  }

  // Łeb wielki jak kula, z pomarańczowym policzkiem i czarną łzą przy dziobie.
  m.within([0, 62 + breath * 0.4, 26.6], [bow - cry * 0.3, tick, tick * 0.4], () => {
    m.ball([0, 3, 0], [11.4, 11.6, 12], ASH, 11)
    for (const side of SIDES) {
      m.ball([side * 7.8, 0.4, 2.4], [4.4, 5.2, 5.4], CHEEK, 8)
      m.tube([[side * 7.2, 5.6, 8], [side * 7.6, 0, 8.6], [side * 7, -5.6, 7.4]], [1.5, 1.6, 0.5], COAL, { sides: 5 })
      m.tube([[side * 5, 5, 10], [side * 5.4, 0, 10.4], [side * 4.8, -5, 9]], [1.3, 1.4, 0.5], WHITE, { sides: 5 })
      m.ball([side * 8.6, 6.4, 5], [2.5, 2.8, 2.8], INK, 8)
      m.ball([side * 9.4, 6.4, 5.6], [2, 2.2, 2.2], IRIS, 8)
      m.ball([side * 10.2, 6.4, 6.2], [1.3, 1.4, 1.4], INK, 7)
      m.ball([side * 10.6, 7.4, 7], [0.6, 0.6, 0.6], GLINT, 5)
    }
    m.tube([[0, 4.4, 8], [0, 3.4, 15.4 - cry], [0, -0.6 + cry * 2, 22.6 - cry * 2]], [[5.6, 5.2], [3.8, 3.4], 0.3], BEAK, { sides: 7, front: [0, 1, 0] })
    m.within([0, -0.6, 8.4], [cry * 0.75, 0, 0], () => m.tube([[0, -0.6, 0], [0, -0.6, 6], [0, 0.4, 11.4]], [[4.6, 2.6], [3, 2], 0.3], BEAK, { sides: 6, front: [0, 1, 0] }))
    if (cry > 0.2) m.ball([0, -0.6, 11], [3, 1.6 * cry + 0.4, 3.4], INK, 6)
    if (saddled) {
      // Uzda: rzemienie od dzioba za głowę.
      for (const side of SIDES) m.tube([[side * 5.4, 2, 9.6], [side * 10.6, 2, 2], [side * 9, 1, -6]], [0.9], LEATHER, { sides: 4 })
      m.tube([[-5.6, 2, 9.4], [0, 8.4, 11.2], [5.6, 2, 9.4]], [0.9], LEATHER, { sides: 4 })
    }
  })

  if (!saddled) {
    m.leave()
    return
  }
  // Uprząż: popręg, napierśnik ze sprzączkami i tarcza z orłem.
  const girth = (z: number, tall: number, r: number): Vec[] => Array.from({ length: 12 }, (_, i): Vec => [Math.sin((i / 12) * Math.PI * 2) * r, tall + Math.cos((i / 12) * Math.PI * 2) * r * 0.98, z])
  m.tube(girth(-3, 38.4 + breath, 16.8), [[1, 1.9]], LEATHER, { sides: 4, closed: true, front: [0, 0, 1] })
  for (const side of SIDES) {
    m.tube([[side * 14.6, 48, -2], [side * 15, 46, 9], [side * 10.4, 42, 21], [0, 39.4, 27.4]], [[1.5, 1.1]], LEATHER, { sides: 4 })
    m.box([side * 14.6, 46, 9], [1.8, 4.6, 4.2], GOLD)
    m.tube([[side * 13.4, 52, 20], [side * 15, 48, 6]], [0.8], LEATHER, { sides: 4 })
  }
  m.within([0, 38.6, 28], [0.16, 0, 0], () => {
    m.loft([{ y: -8.6, rx: 0.6, rz: 1 }, { y: -4, rx: 5.6, rz: 1.6 }, { y: 5.6, rx: 7, rz: 1.6 }, { y: 6.4, rx: 6.8, rz: 1.2 }], 8, GOLD)
    m.loft([{ y: -7, rx: 0.6, rz: 1.8 }, { y: -3.4, rx: 4.8, rz: 2.4 }, { y: 5, rx: 6, rz: 2.4 }], 8, CRIMSON)
    eagle(m, (x, y) => [x, y - 0.4, 3], 0.95)
  })
  // Czaprak i siodło.
  m.loft([{ y: 46, rx: 16.4, rz: 10, z: -6 }, { y: 51, rx: 14.4, rz: 9, z: -6 }, { y: 54.6, rx: 8, rz: 7.4, z: -6 }], 10, CRIMSON)
  m.loft([{ y: 53, rx: 7.4, rz: 8.6, z: -6 }, { y: 56, rx: 6, rz: 7.8, z: -6 }], 8, LEATHER)
  m.tube([[-5, 55, -14], [0, 60, -15.4], [5, 55, -14]], [2], LEATHER, { sides: 5 })
  m.leave()
}

const loose = new Model()
/** Sam zeberopodobny, bez jeźdźca: wybiega z mroku, ucieka albo niesie tego, czyimi oczami patrzymy. */
export function drawSteed(target: Surface, lens: Lens, placement: Placement, steed: Steed, time: number, options: RenderOptions = {}): void {
  const t = Math.floor(time * SKETCH_FPS) / SKETCH_FPS
  const depth = Math.max(0.05, (placement.x - lens.x) * lens.fx + (placement.y - lens.y) * lens.fy)
  loose.begin(time, (lens.focal / depth) * placement.unit)
  buildSteed(loose, steed, t)
  loose.paint(target, lens, placement, { fringe: FRINGE, ...options })
}

/** Róg myśliwski: wąski ustnik w punkcie (0, 0, 0), a czara wygina się w górę. */
export function warHorn(m: Model): void {
  m.tube([[0, 0, 0], [0, -3, 5], [1, -4, 11], [3, -1, 17], [5, 5, 21]], [0.9, 1.7, 2.7, 3.8, 5], HORN, { sides: 8 })
  m.tube([[4.8, 4.4, 20.6], [5.4, 6.2, 21.6]], [5.4], GOLD, { sides: 8 })
  m.tube([[0, -3, 5], [0.2, -3.4, 6.6]], [2.3], GOLD, { sides: 7 })
  m.tube([[1, -4, 11], [1.3, -3.8, 12.6]], [3.3], GOLD, { sides: 7 })
}

/** Płaszcz z wielkim orłem: rozwiany, postrzępiony, z białym brzegiem. `blow` 0–1 – jak mocno niesie go pęd. */
function cape(m: Model, t: number, blow: number, low: number, up: number): void {
  const rows = 6
  const at = (x: number, k: number): Vec => {
    const u = k / rows
    const wave = Math.sin(t * (2.2 + blow * 4) - u * 4 + x * 1.3) * (0.8 + u * 3.2) * (0.5 + blow)
    const fall = between([0, 62 + up, -6], between([0, low, -19], [0, 46, -62], blow), u)
    const wide = 10 + u * (13 + blow * 6)
    return [x * wide + Math.sin(t * 1.4 + u * 2) * u * 2, fall[1] + Math.abs(x) * (blow * u * 5) + wave * blow * 0.8, fall[2] - wave - (1 - Math.abs(x)) * 2.4]
  }
  const cut = (x: number): number => rows - (Math.abs(Math.round(x * 7)) % 2 ? 0.55 : 0)
  const line = (x: number): Vec[] => Array.from({ length: rows + 1 }, (_, k) => at(x, k === rows ? cut(x) : k))
  const steps = [-1, -0.72, -0.43, -0.14, 0.14, 0.43, 0.72, 1]
  m.merged(() => {
    for (let i = 1; i < steps.length; i++) m.ribbon(line(steps[i - 1]), line(steps[i]), CRIMSON)
  })
  for (const side of SIDES) m.ribbon(line(side * 1), line(side * 0.86).map((p) => add(p, [0, 0.2, -0.4])), WHITE)
  // Orzeł na plecach, nieco nad materiałem.
  if (m.detailed) eagle(m, (x, y) => add(at(x / 17, 3.1 - y / 7.2), [0, 0, -1.4]), 2.3)
}

/** Kita na hełmie: długie pióra, czerwone i białe, odrzucone w tył. */
function crest(m: Model, t: number, blow: number, accent: Dye): void {
  for (const [i, [side, high, long, material]] of ([[-2.4, 9, 24, PLUME], [2.4, 10, 25, WHITE], [-1, 13, 29, WHITE], [1.2, 15, 31, PLUME], [0, 17, 27, PLUME]] as const).entries()) {
    const drift = Math.sin(t * 2.3 + i * 1.3) * (1.4 + blow * 2)
    const spine: Vec[] = [[side * 0.3, 19, -2], [side * 0.8, 20 + high * 0.6, -6 - long * 0.18], [side * 1.4 + drift * 0.5, 20 + high * (0.75 - blow * 0.4), -6 - long * 0.55], [side * 2 + drift, 18 - blow * 2 - i, -6 - long]]
    m.tube(spine, [[1.2, 0.8], [2.8, 1.4], [3, 1.3], 0.2], material, { sides: 5 })
  }
  m.tube([[0, 17.6, -1.4], [0, 22, -2.8]], [1.9, 1.5], GOLD, { sides: 6 })
  m.ball([0, 22.4, -2.8], [1.9, 1.6, 1.9], accent, 6)
}

/** Hełm z zamkniętą przyłbicą i złotą koroną. */
function helmet(m: Model, t: number, blow: number, accent: Dye): void {
  const at = onFront(HELM, 0.35)
  m.loft([{ y: -6, rx: 8.4, rz: 7.4 }, { y: -1, rx: 6.8, rz: 6.8 }, { y: 3, rx: 6.6, rz: 7 }], 9, MAIL)
  m.loft(HELM, 10, STEEL)
  // Przyłbica z ostrym dziobem, szpara na oczy i otwory do oddychania.
  m.tube([add(at(0, 11.6), [0, 0, 0]), add(at(0, 7), [0, 0, 1.8]), add(at(0, 1.4), [0, 0, 1])], [[1, 0.8], [1.5, 1.2], [1, 0.8]], DARK_STEEL, { sides: 4 })
  for (const side of SIDES) {
    m.patch([at(side * 0.9, 9.2), at(side * 6.4, 9.8), at(side * 6.6, 11.3), at(side * 0.9, 10.9)], INK)
    if (m.detailed) for (const [x, y] of [[2.2, 5.8], [4, 5.6], [2.4, 3.8], [4.2, 3.8]]) m.ball(at(side * x, y), [0.5, 0.5, 0.35], INK, 5)
    m.ball([side * 8, 10, 0], [1.3, 1.7, 1.7], GOLD, 7)
    m.tube([at(side * 6.8, 8), at(side * 4.6, 7.2), at(side * 1, 7.6)], [0.6], DARK_STEEL, { sides: 4 })
  }
  // Korona opasuje dzwon hełmu.
  m.loft([{ y: 13, rx: 8.3, rz: 8.9, z: 0.3 }, { y: 15.2, rx: 8, rz: 8.6, z: 0.2 }], 12, GOLD)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const [x, z] = [Math.sin(a) * 7.9, Math.cos(a) * 8.5 + 0.2]
    m.tube([[x, 14.6, z], [x * 0.98, 19.4, z * 0.98]], [1.5, 0.3], GOLD, { sides: 4 })
  }
  m.ball([0, 14.4, 9.2], [1.3, 1.3, 0.7], accent, 6)
  crest(m, t, blow, accent)
}

export function buildWernyhora(m: Model, { look, stance, candle, gaze = 0, stride = 0, blade: held, pose, mount = null, horn = 0 }: Posed, t: number): void {
  const accent = accentOf(look)
  const awake = pose.shut <= 0.5
  const show = stance === 'show'
  const sunk = mount ? 0 : pose.crouch * 15 + pose.kneel * 11
  const hem = (y: number) => Math.max(y, sunk + 1.5 + (y - 21) * 0.4)
  const up = awake ? Math.sin(t * 2.2) * 0.6 : 0
  const sway = awake ? Math.sin(t * 1.5) * 1 : 0
  const blow = mount ? 0.35 + Math.min(0.65, Math.abs(mount.stride) + (mount.flap ?? 0)) : Math.min(0.5, Math.abs(stride) * 0.5)
  if (mount) {
    buildSteed(m, mount, t)
    const bounce = Math.abs(mount.stride) * 2.6
    m.enter([0, SADDLE.up + bounce + (mount.rear ?? 0) * 8, SADDLE.back - (mount.rear ?? 0) * 6], [(mount.rear ?? 0) * -0.35, 0, 0])
  } else m.enter([0, 0, 0], [0, 0, 0])

  // Nogi w nagolennikach i nakolannikach; w siodle obejmują boki ptaka.
  for (const side of SIDES) {
    const step = stride * side
    const foot = Math.max(0, step) * 3.4
    const hip: Vec = [side * 4.6, 41 - sunk, 0]
    const knee: Vec = mount ? [side * 17, 33, 11] : [side * (6.4 + pose.crouch * 2.6), 23 + foot * 0.6 - sunk * 0.3, 1.6 + step * 5 + sunk * 0.75]
    const ankle: Vec = mount ? [side * 18.6, 12, 4] : [side * 6.8, 5 + foot - pose.kneel, step * 8 - pose.kneel * 7]
    m.tube([hip, between(hip, knee, 0.5), knee], [5.4, 5.6, 4.6], DARK_STEEL, { sides: 7 })
    m.ball(knee, [4.8, 4.8, 5], STEEL, 7)
    m.ball(add(knee, [side * 2.2, 0, 1]), [2.6, 3.6, 3.4], GOLD, 6)
    m.tube([knee, between(knee, ankle, 0.4), ankle], [4.2, 4.6, 3.2], STEEL, { sides: 7 })
    m.within(ankle, [pose.kneel * 1.1, side * (mount ? 0.16 : 0.22), 0], () => {
      m.loft([{ y: -4.8, rx: 4, rz: 8, z: 3.4 }, { y: -2, rx: 4.2, rz: 7.6, z: 3 }, { y: 2, rx: 3.6, rz: 4.4, z: 0.4 }], 8, STEEL)
      m.tube([[0, -3.4, 9], [0, -3.4, 14.6]], [[3, 1.8], [0.5, 0.5]], DARK_STEEL, { sides: 5 })
      if (mount) m.tube([[-4.6, 4, 2], [-4.8, -5.4, 2], [4.8, -5.4, 2], [4.6, 4, 2]], [0.8], LEATHER, { sides: 4 })
    })
  }

  m.enter([0, -sunk, 0], [0, 0, 0])
  // Kremowa spódnica spod kaftana, rozcięta do jazdy.
  if (mount) {
    for (const side of SIDES) m.ribbon([[side * 3, 44, 7], [side * 11, 40, 10], [side * 16.6, 30, 8 + sway]], [[side * 8, 44, -7], [side * 15, 38, -9], [side * 18, 25 + sway, -15]], CREAM)
  } else {
    m.loft([{ y: hem(21), rx: 15.4, rz: 12.6, x: sway * 0.6, folds: 0.1 }, { y: 34, rx: 12, rz: 10, x: sway * 0.2, folds: 0.06 }, { y: 45, rx: 9.4, rz: 7.4 }], 12, CREAM, { gap: 0.5 })
    m.ribbon([[-5.4, 44, 8.6], [-6.4, 33, 11], [-6.8 + sway, hem(20), 13]], [[5.4, 44, 8.6], [6.4, 33, 11], [6.8 + sway, hem(20), 13]], CRIMSON)
  }

  m.hinge([0, 43, 0], [pose.pitch, 0, pose.roll])
  cape(m, t, blow, hem(13), up)
  const chest = CHEST.map((ring) => (ring.y > 50 ? { ...ring, y: ring.y + up } : ring))
  const front = onFront(chest, 0.5)
  m.loft(chest, 10, STEEL)
  // Szkarłatny kaftan z orłem.
  const rows = [43, 49, 55 + up, 60.6 + up]
  m.ribbon(rows.map((y, i) => front(-6.4 - i * 0.7, y)), rows.map((y) => front(0, y)), CRIMSON)
  m.ribbon(rows.map((y) => front(0, y)), rows.map((y, i) => front(6.4 + i * 0.7, y)), CRIMSON)
  eagle(m, (x, y) => add(front(x, 53.4 + up + y), [0, 0, 0.7]), 1.35)
  // Pas ze sprzączką i szarfa w kolorze gracza.
  m.loft([{ y: 41, rx: 10.4, rz: 8.6 }, { y: 45, rx: 10.2, rz: 8.6 }], 10, LEATHER)
  m.box([0, 43, 9], [5.4, 4.8, 1.4], GOLD)
  m.box([0, 43, 9.8], [2.8, 2.4, 0.8], LEATHER)
  m.loft([{ y: 45, rx: 10.6, rz: 8.9 }, { y: 47.4, rx: 10.6, rz: 8.9 }], 10, accent)
  m.ribbon([[6, 45, 8], [7.6 + sway, 34, 11], [8 + sway, hem(25), 13]], [[10, 45, 5.6], [11.6 + sway, 35, 9], [12.6 + sway, hem(27), 11]], accent)
  // Biała chusta pod szyją.
  m.loft([{ y: 58.4 + up, rx: 11, rz: 8.8, z: 0.4, folds: 0.1 }, { y: 62.4 + up, rx: 9, rz: 8, z: 0.4, folds: 0.1 }, { y: 66 + up, rx: 6.4, rz: 6.4 }], 12, CREAM)
  m.ribbon([[-4, 60 + up, 9], [-6 + sway * 0.4, 50, 10.4]], [[-0.6, 60 + up, 9.6], [-2.6 + sway * 0.4, 49, 11]], CREAM)

  // Naramienniki z folg i ręce w pancernych rękawicach.
  const reach = (side: 1 | -1, hand: Vec) => {
    const shoulder: Vec = [side * 12.4, 58.6 + up, 0]
    const elbow = arm(m, side, shoulder, hand, 11.4, [4.4, 3.8, 2.9], MAIL, STEEL)
    m.ball(add(shoulder, [side * 0.8, 1, 0]), [6, 5.2, 6], STEEL, 8)
    m.ball(add(shoulder, [side * 2.4, -2.6, 0]), [5, 3.8, 5.4], DARK_STEEL, 8)
    m.tube([add(shoulder, [side * -2, 5, 3.4]), add(shoulder, [side * 2, 6, 0]), add(shoulder, [side * -2, 5, -3.4])], [0.9], GOLD, { sides: 4 })
    m.ball(elbow, [4.2, 4, 4.2], STEEL, 7)
    m.tube([between(elbow, hand, 0.55), between(elbow, hand, 0.86)], [3.4, 4.9], STEEL, { sides: 7 })
    fist(m, hand, DARK_STEEL, 3.8)
  }
  const posed = (side: 1 | -1, calm: Vec) => handOf(pose, side, calm, side < 0 ? [-24, 47, 0] : [22, 68, 1])
  if (pose.limp > 0.5) {
    reach(-1, posed(-1, [-13.4, 45, 4]))
    reach(1, posed(1, [16.4, 45, 4]))
  } else {
    // Lewa ręka niesie lancę: pieszo pionowo, w siodle złożoną do szarży.
    const calm: Vec = mount ? [-15, 50 + up, 8] : show ? [-19, 56 + up, 8] : [-16.4, 47 + up * 0.5, 7 - stride * 3]
    const lance = posed(-1, held ? cutAt(held.swing) : calm)
    if (held && held.kind !== 'lance') blade(m, lance, held)
    else {
      const rest: Vec = mount ? [0.1, 0.34 - Math.abs(mount.stride) * 0.12, 1] : show ? [-0.16, 1, 0.34] : [-0.05, 1, 0.08]
      const way: Vec = held ? between([-0.2, 0.7, 0.6], [0.16, -0.06, 1], held.swing) : rest
      m.along(held ? add(lance, [0, 0, -6 + held.swing * 12]) : lance, way, [0.9, 0.3, 0.4], () => HELD.lance(m), mount ? 0.5 : 0.44)
    }
    reach(-1, lance)
    if (horn > 0) {
      const mouth: Vec = [0.6, 65.6 + up, 11.6]
      const hand = between([15, 44, 8], [4.6, 62 + up, 19], horn)
      m.along(horn > 0.5 ? mouth : add(hand, [-4, 4, -7]), [0.1, 1, -0.2 + horn * 0.5], [0.1, -0.2, 1], () => warHorn(m), 0.95)
      reach(1, hand)
    } else {
      const hand = posed(1, [FIGURE_FLAME[0], FIGURE_FLAME[1] - 15.5, FIGURE_FLAME[2]])
      if (candle || show) candleIn(m, hand)
      reach(1, hand)
    }
  }
  m.within([0, 65 + up * 1.1, 0.4], [awake ? pose.head - horn * 0.26 : -0.1, awake ? -gaze : 0, awake ? Math.sin(t * 1.1) * 0.03 : 0.14], () => helmet(m, t, blow, accent))
}

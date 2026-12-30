import type { HeroKind } from '../game/types.ts'
import { sabre } from './armory.ts'
import { add, between, dye, dyeOf, flat, FRINGE, glow, jointOf, Model, onFront, SKETCH_FPS, type Dye, type Lens, type Placement, type RenderOptions, type Ring, type Vec } from './model.ts'
import type { PlayerLook } from './palette.ts'
import type { Surface } from './spray.ts'
import { drawFlame } from './sprites.ts'

// Postacie graczy jako modele 3D: komiksowe proporcje (długie nogi, wielkie buty i dłonie).
// Jednostka to 1/82 wzrostu. Osie opisuje model.ts.

/** Bok jednostki modelu w płytkach lochu: postać ma 82 jednostki wzrostu, nie licząc czapki i piór. */
export const FIGURE_UNIT = 0.335 / 82
/** Płomień świecy trzymanej w ręce. */
const FIGURE_FLAME: Vec = [18, 67.5, 11]

/** idle – stoi, show – popisuje się na ekranie wyboru, lying – leży nieprzytomna. */
export type Stance = 'idle' | 'show' | 'lying'

export interface Figure {
  hero: HeroKind
  look: PlayerLook
  stance: Stance
  /** Czy trzyma płonącą świecę. */
  candle: boolean
  /** Czy walczy dwiema szablami (Kmicic z mieczem). */
  fencing: boolean
  /** O ile głowa jest obrócona względem ciała, w radianach (dodatnio – w prawo postaci). */
  gaze?: number
}

const CRIMSON = dye('#d8464a', '#a5252f', '#631321')
const GOLD = dye('#ffe58a', '#dba425', '#8a5a1c')
const CREAM = dye('#fbf0d2', '#dcc597', '#9c7f58')
const FUR = dye('#8d6c4c', '#5c412f', '#35231b')
const PALE = dye('#ffd9b3', '#ecb189', '#bb7562')
const MANE = dye('#7a5030', '#4d2f1e', '#2c1912')
const SAFIAN = dye('#f7d85a', '#d09a28', '#865518')
const NAVY = dye('#50629f', '#324275', '#1e274c')
const PLUME = dye('#ffffff', '#d3dcec', '#8996b8')
const TURQUOISE = dye('#62e8d2', '#27b5a6', '#0f6e74')
const BRONZE = dye('#eaae7c', '#cb8457', '#86503d')
const RAVEN = dye('#4a4370', '#2a2447', '#17132b')
const HIDE = dye('#a86a4c', '#74443a', '#432630')
const FLEECE = dye('#fbf3e4', '#d6c7b4', '#94857f')
const WAX = dye('#fff6da', '#eacb9a', '#a9794f')
const TATTOO = flat('#1f2a5c')
const PAINT = flat('#3fd9c4')
const WHITE = flat('#ffffff')
const INK = flat('#150d29')
const LIPS = flat('#9c3f4c')
const BLUE = flat('#324275')
const GEM = flat('#d8464a')
const ORB = glow('#3fd9c4')
const SPARK = glow('#ffffff')

const model = new Model()

/** Gdzie w lochu płonie świeca postaci, która stoi w `pose`. */
export function candleOf({ x, y, yaw }: { x: number; y: number; yaw: number }): { x: number; y: number; h: number } {
  const [side, up, ahead] = FIGURE_FLAME.map((v) => v * FIGURE_UNIT)
  const [cos, sin] = [Math.cos(yaw), Math.sin(yaw)]
  return { x: x - side * cos + ahead * sin, y: y - side * sin - ahead * cos, h: up }
}

/** Rysuje postać, a na końcu płomień świecy – o ile ciało go nie zasłania. */
export function drawFigure(target: Surface, lens: Lens, placement: Placement, figure: Figure, time: number, options: RenderOptions = {}): void {
  // Ruch przeskakuje z klatki na klatkę, jak w filmie rysunkowym.
  const t = Math.floor(time * SKETCH_FPS) / SKETCH_FPS
  const depth = Math.max(0.05, (placement.x - lens.x) * lens.fx + (placement.y - lens.y) * lens.fy)
  model.begin(time, (lens.focal / depth) * placement.unit)
  const build = figure.hero === 'kmicic' ? buildKmicic : buildShaman
  if (figure.stance === 'lying') model.within([0, 7.5, 40], [-Math.PI / 2, 0, 0.12], () => build(model, figure, 0))
  else build(model, figure, t)
  model.paint(target, lens, placement, { fringe: FRINGE, ...options })
  if (!figure.candle || figure.stance === 'lying' || (figure.fencing && figure.hero === 'kmicic')) return
  const { x, y, z, scale } = model.spotOf(FIGURE_FLAME)
  if (z < 0.08) return
  const visible = (px: number, py: number) => !model.hides(px, py, z) && (options.visible?.(px, py, z) ?? true)
  drawFlame(target, { x, y, scale, seed: 11, visible }, 0, 0, 4.4, time, 90)
}

// ---------- Wspólne kawałki ----------

const SIDES = [-1, 1] as const
const accentOf = ({ light, main, dark }: PlayerLook): Dye => dyeOf([light, main, dark])

/** Oko z ciężką górną powieką. */
function eye(m: Model, at: (x: number, y: number) => Vec, x: number, y: number, side: number, iris: Dye, open: boolean): void {
  if (!open) {
    m.tube([at(x - 1.7, y), at(x, y - 0.7), at(x + 1.7, y)], [0.4], INK, { sides: 4 })
    return
  }
  m.patch([at(x - 1.8, y - 1.3), at(x + 1.8, y - 1.3), at(x + 1.9, y + 1.4), at(x - 1.9, y + 1.4)], WHITE)
  const shifted = (u: number, v: number): Vec => add(at(x + u, y + v), [0, 0, 0.25])
  m.patch([shifted(-0.9, -1.3), shifted(0.9, -1.3), shifted(0.9, 1.4), shifted(-0.9, 1.4)], iris)
  m.patch([add(shifted(-0.5, -0.8), [0, 0, 0.2]), add(shifted(0.5, -0.8), [0, 0, 0.2]), add(shifted(0.5, 0.8), [0, 0, 0.2]), add(shifted(-0.5, 0.8), [0, 0, 0.2])], INK)
  m.tube([at(x - side * 1.8, y + 1.5), at(x + side * 2.2, y + 1.7)], [0.55], INK, { sides: 4 })
}

/** Wielka, kanciasta dłoń zaciśnięta w pięść, z kciukiem z przodu. */
function fist(m: Model, at: Vec, skin: Dye, size: number): void {
  m.ball(at, [size, size * 0.95, size], skin, 6)
  m.tube([add(at, [-size * 0.5, -size * 0.1, size * 0.8]), add(at, [size * 0.45, size * 0.35, size * 0.95])], [size * 0.32], skin, { sides: 4 })
}

/** Ręka: ramię, przedramię i pięść; zwraca łokieć. */
function arm(m: Model, side: number, shoulder: Vec, hand: Vec, long: number, [upper, middle, wrist]: Vec, sleeve: Dye, forearm: Dye): Vec {
  const elbow = jointOf(shoulder, hand, long, long, [side, -0.45, -0.55])
  m.merged(() => {
    m.ball(shoulder, [upper * 1.08, upper, upper], sleeve, 6)
    m.tube([shoulder, elbow], [upper, middle], sleeve, { sides: 6 })
  })
  m.tube([elbow, hand], [middle * 0.94, wrist], forearm, { sides: 6 })
  return elbow
}

/** Opaska w poprzek ręki albo nogi, między dwoma miejscami odcinka (0–1). */
function band(m: Model, from: Vec, to: Vec, [start, end]: readonly [number, number], radius: number, material: Dye): void {
  m.tube([between(from, to, start), between(from, to, end)], [radius], material, { sides: 6 })
}

function candleIn(m: Model, [x, y]: Vec): void {
  const [fx, fy, fz] = FIGURE_FLAME
  m.tube([[x, y - 2, fz], [fx, fy - 2, fz]], [2, 1.8], WAX, { sides: 5 })
  m.tube([[fx, fy - 2.4, fz], [fx, fy + 0.4, fz]], [0.4], INK, { sides: 4 })
}

/** Pióro: liść z ciemnym czubkiem, zgięty wzdłuż stosiny. `spine` to jego kolejne punkty. */
function feather(m: Model, spine: readonly Vec[], widths: readonly number[], aside: Vec, material: Dye): void {
  const edge = (way: number) => spine.map((p, i) => add(add(p, aside, widths[i] * way), [0, 0, -widths[i] * 0.35]))
  const last = spine.length - 1
  m.merged(() => {
    m.ribbon(edge(-1).slice(0, last), spine.slice(0, last), material)
    m.ribbon(spine.slice(0, last), edge(1).slice(0, last), material)
    m.ribbon(edge(-1).slice(last - 1), spine.slice(last - 1), INK)
    m.ribbon(spine.slice(last - 1), edge(1).slice(last - 1), INK)
  })
}

// ---------- Kmicic ----------

const KMICIC_HEAD: readonly Ring[] = [
  { y: -0.4, rx: 3.2, rz: 3.4, z: 2.6 },
  { y: 2.6, rx: 5.8, rz: 6, z: 1.4 },
  { y: 8, rx: 7.5, rz: 7.6, z: 0.4 },
  { y: 14, rx: 7.3, rz: 7.7 },
  { y: 17, rx: 6, rz: 6.4, z: -0.3 },
]
const KMICIC_CHEST: readonly Ring[] = [
  { y: 43, rx: 8.6, rz: 6.6 },
  { y: 50, rx: 9.8, rz: 7.2 },
  { y: 57, rx: 12, rz: 8 },
  { y: 61.4, rx: 10.2, rz: 6.6 },
  { y: 64, rx: 5.6, rz: 4.8 },
]

function buildKmicic(m: Model, { look, stance, candle, fencing, gaze = 0 }: Figure, t: number): void {
  const accent = accentOf(look)
  const awake = stance !== 'lying'
  const up = awake ? Math.sin(t * 2.4) * 0.7 : 0
  const sway = awake ? Math.sin(t * 1.5) * 1.1 : 0

  // Nogi w szarawarach i żółte safianowe buty z zadartymi noskami.
  for (const side of SIDES) {
    m.tube([[side * 4, 40, 0], [side * 6.2, 29, 1.2], [side * 6.6, 17, 0]], [3.6, 5.8, 4.6], NAVY, { sides: 6 })
    m.within([side * 6.8, 0, 0], [0, side * 0.24, 0], () => {
      m.loft([{ y: 0, rx: 4.5, rz: 8.6, z: 3.2 }, { y: 3.4, rx: 4.7, rz: 8.2, z: 2.8 }, { y: 7.6, rx: 4.1, rz: 5.2, z: 0.4 }, { y: 16, rx: 4.6, rz: 5 }], 8, SAFIAN)
      m.tube([[0, 2.2, 9.6], [0, 3.6, 13], [0, 6.8, 13.6]], [[2.8, 2], [1.7, 1.4], [0.4, 0.4]], SAFIAN, { sides: 5 })
      m.loft([{ y: 14.6, rx: 5.8, rz: 6 }, { y: 19, rx: 6.3, rz: 6.5 }], 8, SAFIAN)
      m.loft([{ y: -0.2, rx: 4.8, rz: 8.9, z: 3.2 }, { y: 1.4, rx: 4.9, rz: 8.9, z: 3.2 }], 8, HIDE)
    })
  }

  // Żupan, a na nim rozcięty z przodu kontusz obszyty złotem.
  const step = Math.PI / 10
  const coat: readonly Ring[] = [
    { y: 21, rx: 17.6, rz: 14.4, x: sway * 0.6, folds: 0.07 },
    { y: 34, rx: 13, rz: 10.8, x: sway * 0.2, folds: 0.04 },
    { y: 45, rx: 9.2, rz: 7.2 },
  ]
  m.loft([{ y: 23, rx: 10.4, rz: 10 }, { y: 45, rx: 7.8, rz: 6.2 }], 8, CREAM)
  m.loft(coat, 10, CRIMSON, { gap: 0.3 })
  for (const side of SIDES) {
    m.tube(coat.map(({ y, rx, rz, x = 0 }) => [x + Math.sin(side * step) * rx * (side > 0 ? 0.95 : 1), y, Math.cos(step) * rz + 0.4]), [0.9], GOLD, { sides: 4 })
  }

  // Tułów zapięty na złote pętlice.
  const chest = KMICIC_CHEST.map((ring) => (ring.y > 50 ? { ...ring, y: ring.y + up } : ring))
  const front = onFront(chest, 0.3)
  m.loft(chest, 10, CRIMSON)
  const rows = [44, 50, 57 + up, 62.4 + up]
  m.ribbon(rows.map((y, i) => front(-1.8 - i * 0.3, y)), rows.map((y, i) => front(1.8 + i * 0.3, y)), CREAM)
  for (const y of [60, 56.4, 52.8, 49.2]) m.tube([front(-4.4, y + up * 0.8), add(front(0, y + up * 0.8), [0, -0.6, 0.6]), front(4.4, y + up * 0.8)], [0.75], GOLD, { sides: 4 })
  m.loft([{ y: 61.6 + up, rx: 5.6, rz: 5.4 }, { y: 66.4 + up, rx: 5.2, rz: 5.4, z: 0.6 }], 8, CREAM)

  // Wyloty: rozcięte rękawy kontusza zarzucone na plecy.
  for (const side of SIDES) {
    m.ribbon(
      [[side * 7, 61 + up, -5], [side * 9.6, 48, -9.4], [side * 11 + sway, 35, -12.6]],
      [[side * 13.4, 60 + up, -3], [side * 16.6, 48, -7.6], [side * 18 + sway, 37, -10.6]],
      CRIMSON,
    )
  }

  // Pas kontuszowy w kolorze gracza, z frędzlami.
  m.loft([{ y: 41, rx: 10.4, rz: 8.4 }, { y: 47.4, rx: 10, rz: 8.1 }], 10, accent)
  m.loft([{ y: 43.6, rx: 10.7, rz: 8.7 }, { y: 45, rx: 10.6, rz: 8.6 }], 10, GOLD)
  m.ribbon([[-7.6, 42.6, 8.2], [-8.6 + sway * 0.5, 34, 11], [-9.6 + sway, 27, 13.4]], [[-3, 42.6, 9.2], [-3.4 + sway * 0.5, 34, 12], [-4 + sway, 26, 14.4]], accent)
  m.ribbon([[-9.6 + sway, 27, 13.5], [-9.9 + sway, 23.6, 14.2]], [[-4 + sway, 26, 14.5], [-4.2 + sway, 22.6, 15.2]], GOLD)

  // Ręce: barki są szerokie, a dłonie wielkie.
  const reach = (side: 1 | -1, hand: Vec) => {
    const elbow = arm(m, side, [side * 11.8, 58.8 + up, 0], hand, 11, [4.5, 3.9, 2.9], CRIMSON, CREAM)
    band(m, elbow, hand, [0.62, 0.76], 3.7, GOLD)
    fist(m, hand, PALE, 3.7)
  }
  if (!awake) {
    reach(-1, [-24, 47, 0])
    reach(1, [22, 68, 1])
  } else if (fencing) {
    // Popis: zamach oburącz, a w spoczynku szable czekają w dole.
    const show = stance === 'show'
    const swing = Math.sin(t * 3.1) * (show ? 1 : 0.1)
    for (const side of SIDES) {
      const beat = swing * side
      const hand: Vec = show ? [side * (20 + beat), 59 + beat * 5 + up, 7 + beat * 3] : [side * 16.4, 42 + up * 0.5, 7]
      reach(side, hand)
      m.along(hand, show ? [side * 0.5, 0.9, 0.1 + beat * 0.5] : [side * 0.55, -0.5, 0.75], [side, 0.2, 0.4], () => sabre(m))
    }
  } else {
    reach(-1, [-13.4, 45 + up * 0.5, 4])
    const hand: Vec = [FIGURE_FLAME[0], FIGURE_FLAME[1] - 15.5, FIGURE_FLAME[2]]
    if (candle || stance === 'show') candleIn(m, hand)
    reach(1, hand)
  }

  // Głowa: podgolone skronie, sumiaste wąsy i kołpak z czaplim piórem.
  m.within([0, 64 + up * 1.1, 0.4], [awake ? 0 : -0.1, -gaze, awake ? Math.sin(t * 1.2) * 0.03 : 0.14], () => {
    const at = onFront(KMICIC_HEAD)
    m.loft([{ y: -4, rx: 3.8, rz: 3.8 }, { y: 2, rx: 4, rz: 4 }], 6, PALE)
    m.loft(KMICIC_HEAD, 8, PALE)
    m.loft([{ y: 2, rx: 6, rz: 6.6, z: -1 }, { y: 8, rx: 7.9, rz: 8.2, z: -0.4 }, { y: 14, rx: 7.8, rz: 8.4, z: -0.6 }], 8, MANE, { gap: 1.7 })
    for (const side of SIDES) {
      m.ball([side * 7.4, 7.6, -0.2], [1.2, 2.3, 1.6], PALE, 5)
      eye(m, at, side * 3, 8.8, side, BLUE, awake)
      m.tube([at(side * 1.2, 11), at(side * 3.4, 12.2), at(side * 5.6, 11.6)], [0.7, 0.9, 0.4], MANE, { sides: 4 })
      m.tube([add(at(side * 0.3, 4.6), [0, 0, 0.7]), add(at(side * 4, 3.6), [side * 0.6, 0, 1]), [side * 8, 4, 6], [side * 10, 7.4, 4.6]], [1.5, 1.7, 1.1, 0.2], MANE, { sides: 5 })
    }
    m.tube([at(0, 10.4), add(at(0, 6.4), [0, 0, 1.6])], [0.8, 1.7], PALE, { sides: 4 })

    m.loft([{ y: 18.4, rx: 9, rz: 9.4 }, { y: 24, rx: 8.8, rz: 9, x: -0.6 }, { y: 28, rx: 5.6, rz: 5.8, x: -1.6 }, { y: 30, rx: 1.4, rz: 1.4, x: -2.2 }], 8, CRIMSON)
    m.loft([{ y: 12.2, rx: 8.9, rz: 9.4, folds: 0.05 }, { y: 15.6, rx: 10.4, rz: 10.8, folds: 0.05 }, { y: 19.8, rx: 9.6, rz: 10, folds: 0.05 }], 10, FUR)
    m.patch([[-6.8, 17, 9.6], [-4.2, 14.4, 10.6], [-1.6, 17, 10.8], [-4.2, 19.6, 10.4]], GOLD)
    m.patch([[-5.2, 17, 10.6], [-4.2, 16, 11], [-3.2, 17, 11.2], [-4.2, 18, 11]], GEM)
    const drift = sway * 0.8
    feather(m, [[-4.4, 18.6, 9.4], [-7, 26, 8], [-10, 33, 5], [-12.6 + drift, 39, 0.6], [-13 + drift * 1.4, 43, -4]], [0.8, 2.6, 3.4, 2.8, 0.3], [0.9, 0.4, 0], PLUME)
  })
}

// ---------- Szamanka ----------

const SHAMAN_HEAD: readonly Ring[] = [
  { y: -0.2, rx: 2.4, rz: 2.8, z: 2.6 },
  { y: 3, rx: 5, rz: 5.3, z: 1.5 },
  { y: 8.4, rx: 6.8, rz: 7, z: 0.4 },
  { y: 14.4, rx: 6.7, rz: 7.1 },
  { y: 18, rx: 5.2, rz: 5.8, z: -0.3 },
]
const SHAMAN_TOP: readonly Ring[] = [
  { y: 51, rx: 7.4, rz: 6 },
  { y: 56.6, rx: 9.4, rz: 7.3, z: 0.4 },
  { y: 60.8, rx: 9.2, rz: 6.2 },
  { y: 63.6, rx: 4.8, rz: 4.4 },
]
const SHAMAN_WAIST: readonly Ring[] = [
  { y: 44, rx: 7.8, rz: 6 },
  { y: 49, rx: 6.6, rz: 5.2 },
  { y: 54, rx: 7.4, rz: 5.8 },
]
const FEATHERS = 11

function buildShaman(m: Model, { look, stance, candle, gaze = 0 }: Figure, t: number): void {
  const accent = accentOf(look)
  const awake = stance !== 'lying'
  const up = awake ? Math.sin(t * 2.1) * 0.7 : 0
  const sway = awake ? Math.sin(t * 1.4) * 1.2 : 0

  // Długie nogi z opaskami tatuaży i mokasyny z futrem.
  for (const side of SIDES) {
    const hip: Vec = [side * 4.8, 43, 0]
    const knee: Vec = [side * 5.8, 26, 1.6]
    const ankle: Vec = [side * 6.4, 9, 0]
    m.merged(() => {
      m.tube([hip, knee], [5.2, 3.9], BRONZE, { sides: 6 })
      m.tube([knee, between(knee, ankle, 0.4), ankle], [3.8, 4.1, 2.8], BRONZE, { sides: 6 })
    })
    if (side < 0) {
      band(m, hip, knee, [0.5, 0.56], 4.9, TATTOO)
      band(m, hip, knee, [0.64, 0.69], 4.7, TATTOO)
    } else {
      band(m, knee, ankle, [0.22, 0.29], 4.5, TATTOO)
      band(m, knee, ankle, [0.4, 0.45], 4.5, TATTOO)
    }
    m.within([side * 6.5, 0, 0], [0, side * 0.22, 0], () => {
      m.loft([{ y: 0, rx: 4, rz: 7.8, z: 3 }, { y: 3, rx: 4.2, rz: 7.4, z: 2.6 }, { y: 6.8, rx: 3.6, rz: 4.6, z: 0.4 }, { y: 12, rx: 3.6, rz: 3.8 }], 8, HIDE)
      m.tube([[-2.8, 5, 6.6], [0, 5.8, 7], [2.8, 5, 6.6]], [0.6], PAINT, { sides: 4 })
      m.loft([{ y: 10, rx: 4.8, rz: 5, folds: 0.08 }, { y: 13.4, rx: 5.9, rz: 6, folds: 0.08 }, { y: 16.8, rx: 5, rz: 5.2, folds: 0.08 }], 10, FLEECE)
    })
  }

  // Strój: spódnica, długie pasy materiału z przodu i z tyłu oraz pełna góra.
  m.loft([{ y: 34, rx: 12.2, rz: 9.8, folds: 0.05 }, { y: 41, rx: 10.8, rz: 8.6 }, { y: 47, rx: 8.8, rz: 7 }], 10, TURQUOISE)
  for (const face of [1, -1]) {
    const cloth = (x: number, y: number, z: number): Vec => [x * face + sway * ((44 - y) / 26), y, z * face]
    m.ribbon([cloth(-5, 44, 8.4), cloth(-5.6, 32, 10.8), cloth(-5.6, 20, 11.8)], [cloth(5, 44, 8.4), cloth(5.6, 32, 10.8), cloth(5.6, 20, 11.8)], TURQUOISE)
    m.patch([cloth(-5.6, 20, 11.8), cloth(5.6, 20, 11.8), cloth(0, 14.6, 12)], TURQUOISE)
    for (const [y, material] of [[37, GOLD], [31, accent], [25, GOLD]] as const) {
      m.tube([cloth(-5, y + 1.6, 11 + (37 - y) * 0.08), cloth(0, y - 1.8, 11.4 + (37 - y) * 0.08), cloth(5, y + 1.6, 11 + (37 - y) * 0.08)], [0.75], material, { sides: 4 })
    }
  }
  const waist = onFront(SHAMAN_WAIST, 0.4)
  const top = SHAMAN_TOP.map((ring) => ({ ...ring, y: ring.y + up }))
  const chest = onFront(top, 0.4)
  m.loft(SHAMAN_WAIST, 8, BRONZE)
  m.ribbon([waist(-4, 44), waist(-3.6, 49), waist(-4.6, 54)], [waist(4, 44), waist(3.6, 49), waist(4.6, 54)], TURQUOISE)
  m.loft(top, 10, TURQUOISE)
  m.loft([{ y: 50.6 + up, rx: 7.8, rz: 6.4 }, { y: 52 + up, rx: 8.2, rz: 6.7 }], 10, GOLD)
  m.patch([chest(-2.8, 57.4 + up), chest(0, 54.6 + up), chest(2.8, 57.4 + up), chest(0, 60.2 + up)], GOLD)
  m.loft([{ y: 42.6, rx: 10.8, rz: 8.8 }, { y: 47, rx: 9.6, rz: 7.8 }], 10, GOLD)
  m.box([0, 44.8, 8.6], [4.6, 4.4, 1.6], accent)

  // Odkryte ramiona z opaskami tatuaży i bransoletami.
  const reach = (side: 1 | -1, hand: Vec) => {
    const shoulder: Vec = [side * 9.8, 59.4 + up, 0]
    const elbow = arm(m, side, shoulder, hand, 11.2, [3.3, 2.8, 2.3], BRONZE, BRONZE)
    band(m, shoulder, elbow, [0.42, 0.5], 3.5, TATTOO)
    band(m, shoulder, elbow, [0.6, 0.67], 3.4, TATTOO)
    band(m, elbow, hand, [0.2, 0.28], 3.1, TATTOO)
    band(m, elbow, hand, [0.5, 0.76], 3.2, side < 0 ? GOLD : TURQUOISE)
    fist(m, hand, BRONZE, 3.3)
  }
  if (!awake) {
    reach(-1, [-24, 48, 0])
    reach(1, [20, 69, 1])
  } else {
    // Popis: uniesiona dłoń wzbudza światło.
    const show = stance === 'show'
    const cast: Vec = show ? [-19, 67 + Math.sin(t * 2.6) * 2, 7] : [-15.6, 41 + up * 0.5, 4]
    reach(-1, cast)
    if (show) {
      const size = 5 + Math.sin(t * 5) * 0.8
      const middle = add(cast, [-1, 12, 0])
      m.ball(middle, [size, size, size], ORB, 7)
      m.ball(add(middle, [0, 0, 3]), [size * 0.62, size * 0.62, size * 0.62], SPARK, 6)
      for (let i = 0; i < 7; i++) {
        const turn = i * 0.898 + t * 0.9
        const ray = (far: number): Vec => add(middle, [Math.sin(turn) * far, Math.cos(turn) * far, 0])
        m.tube([ray(size + 2.4), ray(size + 5)], [0.6], ORB, { sides: 4 })
      }
    }
    const hand: Vec = [FIGURE_FLAME[0], FIGURE_FLAME[1] - 15.5, FIGURE_FLAME[2]]
    if (candle || show) candleIn(m, hand)
    reach(1, hand)
  }
  m.tube([[-5.2, 63 + up, 3.6], [-3, 60 + up, 7.2], [0, 58.8 + up, 8.4], [3, 60 + up, 7.2], [5.2, 63 + up, 3.6]], [0.8], FLEECE, { sides: 4 })

  m.within([0, 64.4 + up * 1.1, 0.2], [awake ? 0 : -0.1, -gaze, awake ? Math.sin(t * 1.1) * 0.035 : 0.14], () => {
    const at = onFront(SHAMAN_HEAD)
    m.loft([{ y: -4.4, rx: 3, rz: 3 }, { y: 2, rx: 3, rz: 3.2 }], 6, BRONZE)
    m.loft(SHAMAN_HEAD, 8, BRONZE)
    // Twarz: malowane policzki, a włosy splecione w dwa warkocze.
    for (const side of SIDES) {
      eye(m, at, side * 2.8, 8.4, side, PAINT, awake)
      m.tube([at(side * 1.2, 11.2), at(side * 3, 12), at(side * 5, 11.2)], [0.5, 0.6, 0.3], RAVEN, { sides: 4 })
      m.patch([at(side * 2.2, 4.6), at(side * 5.4, 5.6), at(side * 5.4, 6.6), at(side * 2.2, 5.6)], PAINT)
    }
    m.tube([at(0, 9.6), add(at(0, 6), [0, 0, 1])], [0.5, 1.1], BRONZE, { sides: 4 })
    m.patch([at(-1.8, 2.9), at(0, 1.9), at(1.8, 2.9), at(0, 3.7)], LIPS)
    m.loft([{ y: -5, rx: 5.4, rz: 3.4, z: -4 }, { y: 4, rx: 7.4, rz: 7.4, z: -1 }, { y: 12, rx: 7.9, rz: 8.2, z: -0.3 }, { y: 18.4, rx: 6.6, rz: 7 }, { y: 20.6, rx: 2.4, rz: 2.8 }], 10, RAVEN, { gap: 0.98 })
    for (const side of SIDES) {
      const drop = sway * 0.4
      m.tube([[side * 7.2, 8, 2], [side * 8.6, 1, 4.6], [side * 8.8 + drop, -7, 6.8], [side * 8.2 + drop, -14, 7.4]], [2, 2.3, 2.1, 1.3], RAVEN, { sides: 5 })
      for (const y of [-1.4, -5, -8.6]) band(m, [side * 8.7, y, 5.4 + (-1.4 - y) * 0.2], [side * 8.7 + drop * 0.5, y - 1, 5.6 + (-1.4 - y) * 0.2], [0, 1], 2.4, INK)
      band(m, [side * 8.5 + drop, -11, 7.2], [side * 8.3 + drop, -13.4, 7.4], [0, 1], 2.2, GOLD)
    }

    // Pióropusz: wachlarz piór za głową, na zmianę turkusowych, białych i w kolorze gracza.
    for (let i = 0; i < FEATHERS; i++) {
      const way = i - (FEATHERS - 1) / 2
      const turn = way * 0.3 + (awake ? Math.sin(t * 1.9 + i * 0.8) * 0.03 : 0)
      const long = 27 - Math.abs(way) * 1.1
      const out: Vec = [Math.sin(turn), Math.cos(turn), 0]
      const aside: Vec = [Math.cos(turn), -Math.sin(turn), 0]
      const point = (far: number, back: number): Vec => add([0, 13, -3.4 - back - (i % 2) * 0.9], out, far)
      feather(m, [point(5, 0), point(long * 0.55, 1.6), point(long * 0.84, 4), point(long, 6.4)], [1.1, 3, 2.7, 0.3], aside, [TURQUOISE, PLUME, accent][i % 3])
    }
    // Opaska pióropusza.
    const strap: readonly Ring[] = [{ y: 13.2, rx: 8.2, rz: 8.5, z: -0.2 }, { y: 17.6, rx: 8.5, rz: 8.8, z: -0.2 }]
    const over = onFront(strap, 0.2)
    m.loft(strap, 10, GOLD)
    m.tube([-7, -4.2, -1.4, 1.4, 4.2, 7].map((x, i) => over(x, i % 2 ? 16.8 : 14)), [0.7], accent, { sides: 4 })
  })
}

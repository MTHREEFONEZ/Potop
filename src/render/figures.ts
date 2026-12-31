import type { HeroKind, WeaponKind } from '../game/types.ts'
import { battleAxe, dagger, sabre, SHINE, stone } from './armory.ts'
import { add, between, dye, dyeOf, flat, FRINGE, glow, jointOf, Model, onFront, SKETCH_FPS, type Dye, type Lens, type Placement, type RenderOptions, type Ring, type Vec } from './model.ts'
import type { PlayerLook } from './palette.ts'
import { LYING, UPRIGHT, type BodyPose } from './poses.ts'
import { hash2, type Surface } from './spray.ts'
import { drawFlame } from './sprites.ts'

// Postacie graczy jako modele 3D: komiksowe proporcje (długie nogi, wielkie buty i dłonie).
// Jednostka to 1/82 wzrostu. Osie opisuje model.ts.

/** Bok jednostki modelu w płytkach lochu: postać ma 82 jednostki wzrostu, nie licząc czapki i skrzydeł. */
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
  /** Wymach nóg w marszu, od −1 do 1. */
  stride?: number
  /** Broń w lewej ręce i przebieg cięcia: 0 – uniesiona, 1 – po ciosie. */
  blade?: { kind: WeaponKind | 'knife' | 'claws'; swing: number } | null
  /** Upadek, wstawanie, unik albo cios; bez tego decyduje `stance`. */
  pose?: BodyPose | null
}

/** Postać razem z ułożeniem ciała, już ustalonym. */
type Posed = Figure & { pose: BodyPose }

const CRIMSON = dye('#d8464a', '#a5252f', '#631321')
const GOLD = dye('#ffe58a', '#dba425', '#8a5a1c')
const CREAM = dye('#fbf0d2', '#dcc597', '#9c7f58')
const FUR = dye('#8d6c4c', '#5c412f', '#35231b')
const PALE = dye('#ffd9b3', '#ecb189', '#bb7562')
const MANE = dye('#7a5030', '#4d2f1e', '#2c1912')
const SAFIAN = dye('#f7d85a', '#d09a28', '#865518')
const NAVY = dye('#50629f', '#324275', '#1e274c')
const PLUME = dye('#ffffff', '#d3dcec', '#8996b8')
const FAIR = dye('#f6cfb0', '#d79f82', '#935a55')
const HAIR = dye('#b8452f', '#7a2422', '#3d121c')
const SKIRT = dye('#4a3d61', '#2c243f', '#181226')
const VEST = dye('#4a3d55', '#282031', '#15101c')
const PELT = dye('#6f5340', '#45322a', '#251a1a')
const SHOE = dye('#8b8794', '#5d5969', '#383543')
const TAWNY = dye('#c79a62', '#8f653c', '#523622')
const CORAL = dye('#f0705a', '#b52f33', '#651a2a')
const SKULL = dye('#e6d8b4', '#b5a27e', '#6b594c')
const SOCKET = dye('#4a3b63', '#241a36', '#120c1e')
const WING = dye('#a98a72', '#775a50', '#48343c')
const WING_LIGHT = dye('#e2cba0', '#b3936e', '#6d5148')
const WING_RIM = dye('#54415a', '#33263f', '#1d1529')
const HIDE = dye('#a86a4c', '#74443a', '#432630')
const WAX = dye('#fff6da', '#eacb9a', '#a9794f')
const WHITE = flat('#ffffff')
const INK = flat('#150d29')
const LIPS = flat('#9c3f4c')
const BLUE = flat('#324275')
const SILVER = dye('#f2f6fa', '#a9b4c2', '#5f6a7c')
const GEM = flat('#d8464a')
/** Cień pod czaszką, w którym widać tylko blask oczu. */
const SHADE = flat('#2c1626')
const GLEAM = glow('#ffe76a')
const ORB = glow('#3fd9c4')
const SPARK = glow('#ffffff')
const PLASMA = dye('#eefcff', '#a9d3e4', '#5c86a6')
const ECTOPLASM = glow('#9fe4f2')
const VELVET = dye('#5f5878', '#312b43', '#15111f')
const WINE = dye('#7a4a78', '#472748', '#211226')
const LACE = dye('#a7a3b8', '#6d6880', '#3b374b')
const RAVEN = dye('#403c58', '#191623', '#09080f')
const RAVEN_SHEEN = dye('#5a587a', '#26233a', '#0e0c16')
const PLASTER = dye('#e6dfcf', '#b9ae9a', '#7a7064')
const WOUND = dye('#d6a3a8', '#96545f', '#54242f')
const THREAD = flat('#d9d2c2')
const CLAW = flat('#1b1524')
const MAW = flat('#08050c')
/** Tak mocno kryje ciało Czarnej damy: resztę widać na wylot. */
const GHOSTLY = 0.72

const model = new Model()
/** Gdzie w układzie modelu jest płomień: świeca pochyla się razem z ciałem. */
let wick: Vec = FIGURE_FLAME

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
  const pose = figure.pose ?? (figure.stance === 'lying' ? LYING : UPRIGHT)
  const { down, flip, tumble, crouch, limp } = pose
  // Kto leży albo podpiera się rękami, nie ma jak trzymać świecy.
  const candle = figure.candle && (options.solid ?? 1) > 0.5 && limp < 0.1 && down < 0.1 && pose.brace < 0.6 && flip === 0 && tumble === 0
  wick = FIGURE_FLAME
  if (flip !== 0 || tumble !== 0) model.hinge([0, 38 - crouch * 16, 0], [flip, 0, tumble])
  if (down > 0) model.enter([0, 7.5 * down, 40 * down], [(-Math.PI / 2) * down, 0, 0.12 * down])
  BUILD[figure.hero](model, { ...figure, candle, pose }, pose.shut > 0.5 ? 0 : t)
  model.paint(target, lens, placement, { fringe: FRINGE, sheerness: figure.hero === 'dama' ? GHOSTLY : 1, ...options })
  if (!candle || (figure.fencing && figure.hero === 'kmicic')) return
  const { x, y, z, scale } = model.spotOf(wick)
  if (z < 0.08) return
  const visible = (px: number, py: number) => !model.hides(px, py, z) && (options.visible?.(px, py, z) ?? true)
  drawFlame(target, { x, y, scale, seed: 11, visible }, 0, 0, 4.4, time, 90)
}

// ---------- Wspólne kawałki ----------

const SIDES = [-1, 1] as const
/** Dokąd sięga dłoń w tym ułożeniu ciała: `calm` to jej zwykłe miejsce, a `lying` – to u leżącego. */
function handOf({ arms, brace, limp }: BodyPose, side: 1 | -1, calm: Vec, lying: Vec): Vec {
  const raised = between(calm, [side * 25, 72, 5], arms)
  return between(between(raised, [side * 13, 43, 14], brace), lying, limp)
}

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

/** Dłoń z bronią w tym miejscu cięcia: znad ramienia w dół i na skos. */
const cutAt = (swing: number): Vec => between([-17, 62, 2], [-6, 44, 17], swing)

function blade(m: Model, hand: Vec, { kind, swing }: NonNullable<Figure['blade']>): void {
  if (kind === 'claws') return
  m.along(hand, between([-0.35, 1, -0.25], [0.35, -0.15, 1], swing), [0.3, 0.4, 1], () => (kind === 'sword' ? sabre(m) : kind === 'axe' ? battleAxe(m) : dagger(m)), kind === 'axe' ? 0.72 : 1)
}

/** Opaska w poprzek ręki albo nogi, między dwoma miejscami odcinka (0–1). */
function band(m: Model, from: Vec, to: Vec, [start, end]: readonly [number, number], radius: number, material: Dye): void {
  m.tube([between(from, to, start), between(from, to, end)], [radius], material, { sides: 6 })
}

function candleIn(m: Model, hand: Vec): void {
  const [x, y, fz] = hand
  const [fx, fy] = [x, y + 15.5]
  wick = m.at([fx, fy, fz])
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

function buildKmicic(m: Model, { look, stance, candle, fencing, gaze = 0, stride = 0, blade: held, pose }: Posed, t: number): void {
  const accent = accentOf(look)
  const awake = pose.shut <= 0.5
  /** O tyle opadają biodra, gdy zginają się kolana. */
  const sunk = pose.crouch * 15 + pose.kneel * 11
  /** Najniższe miejsce kontusza: u klęczącego kładzie się na ziemi. */
  const hem = (y: number) => Math.max(y, sunk + 1.5 + (y - 21) * 0.4)
  const up = awake ? Math.sin(t * 2.4) * 0.7 : 0
  const sway = awake ? Math.sin(t * 1.5) * 1.1 : 0

  // Nogi w szarawarach i żółte safianowe buty z zadartymi noskami.
  for (const side of SIDES) {
    const step = stride * side
    const foot = Math.max(0, step) * 3.4
    m.tube([[side * 4, 40 - sunk, 0], [side * (6.2 + pose.crouch * 2.6), 29 + foot * 0.6 - sunk * 0.3, 1.2 + step * 5 + sunk * 0.75], [side * 6.6, 17 + foot - pose.kneel * 9, step * 8 + pose.kneel * 6]], [3.6, 5.8, 4.6], NAVY, { sides: 6 })
    m.within([side * 6.8, foot + pose.kneel * 5, step * 8 - pose.kneel * 7], [step * -0.22 + pose.kneel * 1.2, side * 0.24, 0], () => {
      m.loft([{ y: 0, rx: 4.5, rz: 8.6, z: 3.2 }, { y: 3.4, rx: 4.7, rz: 8.2, z: 2.8 }, { y: 7.6, rx: 4.1, rz: 5.2, z: 0.4 }, { y: 16, rx: 4.6, rz: 5 }], 8, SAFIAN)
      m.tube([[0, 2.2, 9.6], [0, 3.6, 13], [0, 6.8, 13.6]], [[2.8, 2], [1.7, 1.4], [0.4, 0.4]], SAFIAN, { sides: 5 })
      m.loft([{ y: 14.6, rx: 5.8, rz: 6 }, { y: 19, rx: 6.3, rz: 6.5 }], 8, SAFIAN)
      m.loft([{ y: -0.2, rx: 4.8, rz: 8.9, z: 3.2 }, { y: 1.4, rx: 4.9, rz: 8.9, z: 3.2 }], 8, HIDE)
    })
  }

  m.enter([0, -sunk, 0], [0, 0, 0])
  // Żupan, a na nim rozcięty z przodu kontusz obszyty złotem.
  const step = Math.PI / 10
  const coat: readonly Ring[] = [
    { y: hem(21), rx: 17.6, rz: 14.4, x: sway * 0.6, folds: 0.07 },
    { y: 34, rx: 13, rz: 10.8, x: sway * 0.2, folds: 0.04 },
    { y: 45, rx: 9.2, rz: 7.2 },
  ]
  m.loft([{ y: hem(23), rx: 10.4, rz: 10 }, { y: 45, rx: 7.8, rz: 6.2 }], 8, CREAM)
  m.loft(coat, 10, CRIMSON, { gap: 0.3 })
  for (const side of SIDES) {
    m.tube(coat.map(({ y, rx, rz, x = 0 }) => [x + Math.sin(side * step) * rx * (side > 0 ? 0.95 : 1), y, Math.cos(step) * rz + 0.4]), [0.9], GOLD, { sides: 4 })
  }

  // Tułów zapięty na złote pętlice; zgina się w pasie.
  m.hinge([0, 43, 0], [pose.pitch, 0, pose.roll])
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
  m.ribbon([[-7.6, 42.6, 8.2], [-8.6 + sway * 0.5, 34, 11], [-9.6 + sway, hem(27), 13.4]], [[-3, 42.6, 9.2], [-3.4 + sway * 0.5, 34, 12], [-4 + sway, hem(26), 14.4]], accent)
  m.ribbon([[-9.6 + sway, hem(27), 13.5], [-9.9 + sway, hem(23.6), 14.2]], [[-4 + sway, hem(26), 14.5], [-4.2 + sway, hem(22.6), 15.2]], GOLD)

  // Ręce: barki są szerokie, a dłonie wielkie.
  const reach = (side: 1 | -1, hand: Vec) => {
    const elbow = arm(m, side, [side * 11.8, 58.8 + up, 0], hand, 11, [4.5, 3.9, 2.9], CRIMSON, CREAM)
    band(m, elbow, hand, [0.62, 0.76], 3.7, GOLD)
    fist(m, hand, PALE, 3.7)
  }
  const posed = (side: 1 | -1, calm: Vec) => handOf(pose, side, calm, side < 0 ? [-24, 47, 0] : [22, 68, 1])
  if (pose.limp > 0.5) {
    reach(-1, posed(-1, [-13.4, 45, 4]))
    reach(1, posed(1, [16.4, 45, 4]))
  } else if (fencing) {
    // Popis: zamach oburącz, a w spoczynku szable czekają w dole.
    const show = stance === 'show'
    const swing = Math.sin(t * 3.1) * (show ? 1 : 0.1)
    for (const side of SIDES) {
      if (held) {
        // Dwa cięcia, jedno tuż po drugim.
        const cut = side < 0 ? held.swing : Math.max(0, held.swing * 1.5 - 0.5)
        const [x, y, z] = cutAt(cut)
        const hand = posed(side, [x * -side, y, z])
        reach(side, hand)
        m.along(hand, between([side * 0.35, 1, -0.25], [side * -0.35, -0.15, 1], cut), [side, 0.4, 0.6], () => sabre(m))
        continue
      }
      const beat = swing * side
      const hand = posed(side, show ? [side * (20 + beat), 59 + beat * 5 + up, 7 + beat * 3] : [side * 16.4, 42 + up * 0.5, 7])
      reach(side, hand)
      m.along(hand, show ? [side * 0.5, 0.9, 0.1 + beat * 0.5] : [side * 0.55, -0.5, 0.75], [side, 0.2, 0.4], () => sabre(m))
    }
  } else {
    const free = posed(-1, held ? cutAt(held.swing) : [-13.4, 45 + up * 0.5, 4 - stride * 5])
    reach(-1, free)
    if (held) blade(m, free, held)
    const hand = posed(1, [FIGURE_FLAME[0], FIGURE_FLAME[1] - 15.5, FIGURE_FLAME[2]])
    if (candle || stance === 'show') candleIn(m, hand)
    reach(1, hand)
  }

  // Głowa: podgolone skronie, sumiaste wąsy i kołpak z czaplim piórem.
  m.within([0, 64 + up * 1.1, 0.4], [awake ? pose.head : -0.1, -gaze, awake ? Math.sin(t * 1.2) * 0.03 : 0.14], () => {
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
const SHAMAN_BODICE: readonly Ring[] = [
  { y: 41, rx: 8.4, rz: 6.6 },
  { y: 48, rx: 7.2, rz: 5.8 },
  { y: 56.6, rx: 9.2, rz: 7.2, z: 0.4 },
  { y: 60.8, rx: 9, rz: 6.2 },
  { y: 63.6, rx: 4.8, rz: 4.4 },
]
const SHAMAN_SKIRT: readonly Ring[] = [
  { y: 1.6, rx: 16, rz: 13.6, folds: 0.13 },
  { y: 20, rx: 13, rz: 11, folds: 0.1 },
  { y: 34, rx: 10.6, rz: 8.8, folds: 0.05 },
  { y: 43, rx: 8.4, rz: 6.8 },
]
/** Pukle po jednej stronie głowy: skąd zwisają, jak daleko odstają na dole i jak są długie. */
const CURLS: readonly (readonly [x: number, y: number, z: number, out: number, long: number])[] = [
  [7.4, 11, 2.6, 2.4, 14],
  [8.2, 11, -0.6, 3.4, 18],
  [7.8, 10, -4, 3.6, 19],
  [5.4, 10, -7, 2.4, 20],
  [2, 10, -8.4, 1, 21],
  [8, 6, 1, 4.4, 9],
  [7, 6, -5.6, 5, 12],
  [3.6, 5, -8.6, 3, 13],
]
/** Futro z tyłu i po bokach: kąt od przodu i wysokość, na której zaczyna się kosmyk. */
const TUFTS: readonly (readonly [number, number])[] = [1, 1.45, 1.9, 2.35, 2.8, 3.25, 3.7, 4.15, 4.6, 5.05].flatMap((angle, i): [number, number][] => [[angle, 47 + (i % 2) * 2], [angle + 0.2, 54 + (i % 2) * 2]])
/** Kamienie światła przy pasie: kąt od przodu, długość sznurka i wielkość. */
const BELT_STONES: readonly (readonly [number, number, number])[] = [
  [-0.62, 13, 1.9],
  [-0.22, 21, 2.3],
  [0.5, 17, 2.1],
  [1.25, 12, 1.8],
  [-1.5, 18, 2],
  [2.2, 16, 2],
  [-2.4, 13, 1.8],
  [3.14, 20, 2.2],
]

/** Ząb na sznurku z koralikiem. */
function tooth(m: Model, [x, y, z]: Vec, long: number, swing: number): void {
  const end = y - long
  m.tube([[x, y, z], [x + swing, end, z]], [0.35], HIDE, { sides: 4 })
  m.ball([x + swing, end, z], [1, 0.9, 1], CORAL, 5)
  m.tube([[x + swing, end - 0.6, z], [x + swing * 1.2 + 0.3, end - 3, z + 0.3], [x + swing * 1.3 - 0.3, end - 5.6, z]], [1.25, 1, 0.15], SKULL, { sides: 5 })
}

/** Skrzydło ćmy z ciemnym brzegiem i okiem w kolorze gracza; widać je z obu stron. */
function mothWing(m: Model, outline: readonly Vec[], spot: Vec, size: number, accent: Dye): void {
  const middle = outline.reduce((sum, p) => add(sum, p, 1 / outline.length), [0, 0, 0] as Vec)
  m.patch(outline, WING_RIM)
  for (const face of SIDES) {
    const lift = (far: number): Vec => [0, 0, face * far]
    m.patch(outline.map((p) => add(between(middle, p, 0.84), lift(0.35))), WING)
    if (m.detailed) m.patch(outline.map((p) => add(between(middle, p, 0.5), lift(0.6))), WING_LIGHT)
    const disc = (radius: number, far: number, material: Dye) =>
      m.patch(Array.from({ length: 8 }, (_, i) => add(add(spot, [Math.cos(i * 0.785) * radius, Math.sin(i * 0.785) * radius, 0]), lift(far))), material)
    if (m.detailed) disc(size, 0.9, INK)
    disc(size * (m.detailed ? 0.72 : 1), 1.15, accent)
    if (m.detailed) disc(size * 0.3, 1.4, INK)
  }
}

/** Czaszka wielkiej ćmy zamiast kaptura: oczodoły, ryjek, szczęki, czułki i skrzydła. */
function mothSkull(m: Model, accent: Dye, t: number, awake: boolean): void {
  m.loft([{ y: 10.8, rx: 7.9, rz: 8.6, z: 0.3 }, { y: 13.4, rx: 9.2, rz: 10, z: 0.4 }, { y: 18.4, rx: 8.8, rz: 9.4 }, { y: 22.6, rx: 6.2, rz: 6.6, z: -0.6 }, { y: 24.6, rx: 2.2, rz: 2.6, z: -1 }], 10, SKULL)
  m.tube([[0, 22, 6.4], [0, 16.6, 10.6], [0, 12, 11.8], [0, 7.8, 10.8]], [1.4, 2.6, 2, 0.3], SKULL, { sides: 6 })
  if (m.detailed) for (const line of [[[1.4, 24, 3], [2.4, 21.4, 7.4], [1.6, 19.4, 8.8], [2.6, 17.6, 9.6]], [[0, 24.4, -3], [0.8, 21, -8], [-0.6, 17, -9.8], [0.4, 11.6, -9]], [[-8.6, 14, -3], [-7, 15.4, -6], [-4, 14.4, -9], [-0.4, 15.4, -10]], [[8.6, 14, -3], [7, 15.4, -6], [4, 14.4, -9], [0.4, 15.4, -10]]] as const) m.tube(line, [0.35], INK, { sides: 4 })
  const flap = awake ? Math.sin(t * 2.2) * 0.09 : 0
  for (const side of SIDES) {
    m.ball([side * 5.6, 16.6, 7], [3.5, 3.9, 2.6], SOCKET, 8)
    m.tube([[side * 2.4, 19.6, 9.2], [side * 5.6, 21.4, 7.8], [side * 9, 19, 4.4]], [0.9, 1.2, 0.6], SKULL, { sides: 5 })
    m.tube([[side * 7, 12, 6.8], [side * 8.4, 6.4, 7.6], [side * 6, 1.6, 8.4]], [1.7, 1.3, 0.2], SKULL, { sides: 5 })

    // Pierzaste czułki.
    const horn: readonly Vec[] = [[side * 2.8, 22, 5.4], [side * 5.4, 29, 8], [side * 10, 34.6, 8], [side * 15.6, 36.4, 6]]
    m.tube(horn, m.detailed ? [0.9, 0.7, 0.55, 0.3] : [1.2, 1.2, 1.1, 0.6], m.detailed ? FUR : TAWNY, { sides: 4 })
    for (let i = 0; m.detailed && i < 6; i++) {
      const along = 0.7 + i * 0.42
      const step = Math.min(2, Math.floor(along))
      const from = between(horn[step], horn[step + 1], along - step)
      const long = 3.6 - i * 0.4
      m.tube([add(from, [side * -1.4, long, 0]), from, add(from, [side * 1.8, -long * 0.7, 0])], [0.4], TAWNY, { sides: 4 })
    }

    m.within([side * 5, 15, -5], [0, side * (0.24 + flap), 0], () => {
      const at = (x: number, y: number, z: number): Vec => [side * x, y, z]
      mothWing(m, [at(0, -1, -0.8), at(12, -1, -1.6), at(20, -7, -2.2), at(20, -17, -2.2), at(14, -22, -2), at(6, -14, -1.4)], at(14.4, -11.6, -1.9), 3, accent)
      mothWing(m, [at(0, 0, 0), at(7, 14, 0), at(17, 22, 0), at(28, 24, 0), at(22, 6, 0), at(13, -2, 0)], at(16.6, 11.6, 0), 3.8, accent)
      const swing = (seed: number) => (awake ? Math.sin(t * 1.7 + seed) * 0.8 : 0)
      tooth(m, at(20, -16, -2), 4, swing(0))
      tooth(m, at(14, -21.4, -1.8), 5, swing(1.2))
      tooth(m, at(23.4, 9, 0), 7, swing(2.1))
    })
    tooth(m, [side * 8.9, 12.4, 3.4], 5, awake ? Math.sin(t * 1.9 + side) * 0.5 : 0)
  }
}

function buildShaman(m: Model, { look, stance, candle, gaze = 0, stride = 0, blade: held, pose }: Posed, t: number): void {
  const accent = accentOf(look)
  const awake = pose.shut <= 0.5
  /** O tyle opadają biodra; spódnica układa się wtedy szerzej na ziemi. */
  const sunk = pose.crouch * 13 + pose.kneel * 11
  const up = awake ? Math.sin(t * 2.1) * 0.7 : 0
  const sway = awake ? Math.sin(t * 1.4) * 1.2 : 0

  // Szare trzewiki i długa, ciemna spódnica w fałdach.
  for (const side of SIDES) {
    const step = stride * side
    m.within([0, Math.max(0, step) * 2.4, step * 6], [0, 0, 0], () => m.loft([{ y: 0, rx: 3.6, rz: 7, x: side * 5.4, z: 9.4 }, { y: 2.6, rx: 3.4, rz: 6.6, x: side * 5.4, z: 9 }, { y: 5, rx: 2.6, rz: 4, x: side * 5.4, z: 7 }], 8, SHOE))
  }
  const skirt = SHAMAN_SKIRT.map((ring) => ({ ...ring, y: ring.y * (1 - sunk / 43), rx: ring.rx * (1 + (sunk / 43) * (1 - ring.y / 43)), rz: ring.rz * (1 + (sunk / 43) * (1.4 - ring.y / 43)), x: sway * ((43 - ring.y) / 42) }))
  m.loft(skirt, 16, SKIRT)
  for (let i = 0; m.detailed && i < 9; i++) {
    const angle = i * 0.7 + 0.35
    m.tube(skirt.slice(0, 3).map(({ y, rx, rz, x = 0 }) => [x + Math.sin(angle) * rx, y, Math.cos(angle) * rz]), [1.7, 1.2, 0.3], SKIRT, { sides: 4 })
  }

  m.enter([0, -sunk, 0], [0, 0, 0])
  // Gorset sznurowany na kremowej koszuli; tułów zgina się w pasie.
  m.hinge([0, 43, 0], [pose.pitch, 0, pose.roll])
  const bodice = SHAMAN_BODICE.map((ring) => (ring.y > 50 ? { ...ring, y: ring.y + up } : ring))
  const front = onFront(bodice, 0.4)
  m.loft(bodice, 10, VEST)
  m.ribbon([front(-0.6, 55 + up), front(-2.6, 59 + up), front(-3.6, 62.6 + up)], [front(0.6, 55 + up), front(2.6, 59 + up), front(3.6, 62.6 + up)], CREAM)
  if (m.detailed) for (const y of [46.6, 49.4, 52.2]) m.tube([front(-2, y), front(2, y + 1.4)], [0.45], CREAM, { sides: 4 })
  m.loft([{ y: 61.8 + up, rx: 5, rz: 4.8 }, { y: 65.4 + up, rx: 4.4, rz: 4.6, z: 0.4 }], 8, CREAM)

  m.leave()

  // Pas z klamrą, szarfa w kolorze gracza i skórzana torba.
  m.loft([{ y: 40.4, rx: 9.6, rz: 7.9 }, { y: 44.4, rx: 9, rz: 7.4 }], 10, HIDE)
  m.ribbon([[2, 41, 8.6], [2.6 + sway * 0.4, 28 + sunk * 0.3, 11 + sunk * 0.2], [3 + sway * 0.8, 15 + sunk * 0.8, 13 + sunk * 0.4]], [[6.4, 41, 7.4], [8 + sway * 0.4, 28 + sunk * 0.3, 9.4 + sunk * 0.2], [9 + sway * 0.8, 13 + sunk * 0.8, 11.2 + sunk * 0.4]], accent)
  m.ball([0, 42.4, 8.2], [2.6, 2.6, 1], SILVER, 8)
  m.ball([0, 42.4, 9.1], [1.1, 1.1, 0.5], INK, 6)
  m.box([-9.6, 35.6, 4], [5.6, 8, 4.4], HIDE)
  if (m.detailed) for (const x of [-11.6, -9.6, -7.6]) m.tube([[x, 32, 6], [x + sway * 0.4, 25, 7.4]], [0.5], FUR, { sides: 4 })

  // Kamienie, których światło nie opuszcza: wiszą na sznurkach wokół spódnicy.
  BELT_STONES.forEach(([angle, long, size], i) => {
    const swing = awake ? Math.sin(t * 1.6 + i * 1.3) * 0.7 : 0
    const [side, ahead] = [Math.sin(angle), Math.cos(angle)]
    const low = Math.max(42 - long, sunk + 2)
    const grown = (42 - low) / 42
    stone(m, [side * 9.4, 42, ahead * 7.8], [side * (10.6 + grown * 8.4) + sway * grown + swing, low, ahead * (9 + grown * 8)], size)
  })

  m.hinge([0, 43, 0], [pose.pitch, 0, pose.roll])
  // Bufiaste rękawy koszuli z mankietami w kolorze gracza i srebrną bransoletą.
  const reach = (side: 1 | -1, hand: Vec) => {
    const elbow = arm(m, side, [side * 9.8, 59 + up, 0], hand, 11.2, [3.9, 4.3, 3.6], CREAM, CREAM)
    band(m, elbow, hand, [0.6, 0.78], 3.9, accent)
    band(m, elbow, hand, [0.84, 0.9], 3.1, SILVER)
    fist(m, hand, FAIR, 3.2)
  }

  // Futro na ramionach: ciemne z wierzchu, a wzdłuż brzegów rude.
  m.loft(
    [
      { y: 41, rx: 15.4, rz: 11.6, z: -1.4, folds: 0.12, ragged: -3.4 },
      { y: 50, rx: 15.8, rz: 11.4, z: -1, folds: 0.1, ragged: -1.6 },
      { y: 58 + up, rx: 13.6, rz: 9.6, z: -0.6, folds: 0.08 },
      { y: 63 + up, rx: 7, rz: 6.4, z: -0.6 },
    ],
    14,
    PELT,
    { gap: 0.75 },
  )
  if (m.detailed) for (const [angle, y] of TUFTS) {
    const [side, ahead] = [Math.sin(angle), Math.cos(angle)]
    m.tube([[side * 14.6, y, ahead * 10.6 - 0.8], [side * 16.8, y - 3, ahead * 12.6 - 1], [side * 17.4, y - 7.4, ahead * 13 - 1.2]], [1.4, 1.9, 0.2], y > 52 ? PELT : FUR, { sides: 4 })
  }
  for (const side of SIDES) {
    const edge: readonly Vec[] = [[side * 4, 64 + up, -4], [side * 7, 62 + up, 2.6], [side * 9, 58 + up, 6.4], [side * 10, 54, 7.8], [side * 10.6, 50, 8.4], [side * 10.6, 46, 8.4], [side * 10, 41.6, 8], [side * 9.4, 37, 7.6]]
    m.tube(edge, [2.4, 3, 3.9, 3.1, 4, 3.2, 3.6, 0.5], TAWNY, { sides: 6 })
    if (m.detailed) for (const [x, y, z] of [[7.6, 58, 9], [10.8, 55, 11], [8.4, 51, 11.6], [11.8, 48, 11.4], [8.8, 44.6, 11.6], [11, 41.6, 10.6]]) m.tube([[side * x, y + 1.6, z - 0.8], [side * (x + 0.3), y - 1.6, z + 0.6], [side * (x - 0.6), y - 4.4, z - 0.2]], [0.9, 1.3, 0.2], x > 10 ? PELT : FUR, { sides: 4 })
    stone(m, [side * 8.4, 52, 11.6], [side * 8 + sway * 0.3, 44, 12.6], 1.8)
  }

  // Korale i długi sznur z kamieniem.
  for (let i = 0; m.detailed && i < 7; i++) {
    const turn = (i - 3) * 0.36
    m.ball([Math.sin(turn) * 6, 59.6 + up - Math.cos(turn) * 2.4, 4.4 + Math.cos(turn) * 4], [1, 1, 1], CORAL, 5)
  }
  stone(m, [0, 58 + up, 8], [0, 51.4 + up * 0.5, 8.8], 2)

  const posed = (side: 1 | -1, calm: Vec) => handOf(pose, side, calm, side < 0 ? [-24, 48, 0] : [20, 69, 1])
  if (pose.limp > 0.5) {
    reach(-1, posed(-1, [-16.4, 41, 6]))
    reach(1, posed(1, [16.4, 41, 6]))
  } else {
    // Popis: uniesiona dłoń wzbudza światło.
    const show = stance === 'show'
    const cast = posed(-1, show ? [-22, 62 + Math.sin(t * 2.6) * 2, 11] : held ? cutAt(held.swing) : [-16.4, 41 + up * 0.5, 6 - stride * 4])
    reach(-1, cast)
    if (held && !show) blade(m, cast, held)
    if (show) {
      const size = 4.6 + Math.sin(t * 5) * 0.8
      const middle = add(cast, [-1, 11, 2])
      m.ball(middle, [size, size, size], ORB, 7)
      m.ball(add(middle, [0, 0, 3]), [size * 0.62, size * 0.62, size * 0.62], SPARK, 6)
      for (let i = 0; i < 7; i++) {
        const turn = i * 0.898 + t * 0.9
        const ray = (far: number): Vec => add(middle, [Math.sin(turn) * far, Math.cos(turn) * far, 0])
        m.tube([ray(size + 2.4), ray(size + 5)], [0.6], ORB, { sides: 4 })
      }
    }
    const hand = posed(1, [FIGURE_FLAME[0], FIGURE_FLAME[1] - 15.5, FIGURE_FLAME[2]])
    if (candle || show) candleIn(m, hand)
    reach(1, hand)
  }

  m.within([0, 64.4 + up * 1.1, 0.2], [awake ? pose.head : -0.1, awake ? -gaze : 0, awake ? Math.sin(t * 1.1) * 0.035 : 0.14], () => {
    const at = onFront(SHAMAN_HEAD)
    m.loft([{ y: -4.4, rx: 3, rz: 3 }, { y: 2, rx: 3, rz: 3.2 }], 6, FAIR)
    m.loft(SHAMAN_HEAD, 8, FAIR)

    // Oczy toną w cieniu czaszki, a spod niej bije ich blask.
    m.ribbon([at(-6.2, 11), at(-3, 11), at(0, 11), at(3, 11), at(6.2, 11)], [at(-6, 7), at(-3, 5.6), at(0, 6.6), at(3, 5.6), at(6, 7)], SHADE)
    for (const side of SIDES) {
      const lifted = (x: number, y: number, far: number): Vec => add(at(side * x, y), [0, 0, far])
      if (!awake) m.tube([lifted(1.4, 8, 0.4), lifted(3, 7.4, 0.4), lifted(4.8, 8.2, 0.4)], [0.35], GLEAM, { sides: 4 })
      else {
        const wide = m.detailed ? 0 : 0.7
        m.patch([lifted(1 - wide, 8, 0.3), lifted(2.8, 6.5 - wide, 0.3), lifted(5.3 + wide, 9, 0.3), lifted(3, 9.6 + wide, 0.3)], GLEAM)
        m.patch([lifted(1.9, 8, 0.6), lifted(2.9, 7.3, 0.6), lifted(4.2, 8.7, 0.6), lifted(3, 9, 0.6)], SPARK)
        m.shine(lifted(3, 8, 1), 5, SHINE)
      }
    }
    m.patch([at(-1.8, 2.9), at(0, 1.9), at(1.8, 2.9), at(0, 3.7)], LIPS)

    // Burza rudych loków i dwa cienkie warkocze z koralikami.
    m.loft([{ y: -6, rx: 7, rz: 4, z: -5 }, { y: 4, rx: 8, rz: 7.8, z: -1.6 }, { y: 12, rx: 7.9, rz: 8, z: -0.6 }], 10, HAIR, { gap: 1.05 })
    const curls = () => CURLS.forEach(([x, y, z, out, long], n) => {
      for (const side of SIDES) {
        // Sprężynka: pukiel skręca się wokół własnej osi.
        const points = Array.from({ length: 9 }, (_, k): Vec => {
          const down = k / 8
          const turn = k * 1.9 + n
          return [side * (x + out * Math.sin(down * 2)) + Math.cos(turn) * 1.1 + sway * down * 0.3, y - down * long, z + Math.sin(turn) * 1.1 - down * 1.2]
        })
        m.tube(points, points.map((_, k) => (k === 8 ? 0.4 : k % 2 ? 2.2 : 1.7)), HAIR, { sides: 5 })
      }
    })
    if (m.detailed) curls()
    else m.merged(curls)
    for (const side of SIDES) {
      const drop = sway * 0.3
      const plait = () => {
        for (let i = 0; i < 6; i++) m.ball([side * (6.8 - i * 0.24) + drop * i * 0.2, 0.6 - i * 3, 7 + i * 1.05], [1.5, 1.9, 1.4], HAIR, 5)
      }
      if (m.detailed) plait()
      else m.merged(plait)
      m.ball([side * 5.4 + drop, -17.4, 13], [1.5, 1.2, 1.5], CORAL, 5)
      m.tube([[side * 5.4 + drop, -18, 13], [side * 5.4 + drop * 1.2, -21, 13]], [1.2, 0.3], HAIR, { sides: 4 })
    }
    mothSkull(m, accent, t, awake)
  })
}

// ---------- Czarna dama ----------

const LADY_HEAD: readonly Ring[] = [
  { y: -0.6, rx: 2.4, rz: 2.8, z: 2.4 },
  { y: 3, rx: 4.8, rz: 5.2, z: 1.4 },
  { y: 8.4, rx: 6.6, rz: 6.8, z: 0.4 },
  { y: 14, rx: 6.6, rz: 7 },
  { y: 17.6, rx: 5, rz: 5.6, z: -0.3 },
]
const LADY_BODICE: readonly Ring[] = [
  { y: 39, rx: 7, rz: 5.8 },
  { y: 43, rx: 6, rz: 5 },
  { y: 50, rx: 8.4, rz: 6.6, z: 0.4 },
  { y: 54.6, rx: 9, rz: 6 },
  { y: 57.6, rx: 4.6, rz: 4.2 },
]
const LADY_GOWN: readonly Ring[] = [
  { y: 10, rx: 14.6, rz: 12.4, folds: 0.2, ragged: 4.6 },
  { y: 21, rx: 11.8, rz: 10, folds: 0.15 },
  { y: 32, rx: 8.8, rz: 7.4, folds: 0.07 },
  { y: 40.6, rx: 7, rz: 5.8 },
]
/** Kosmyki włosów: kąt od przodu (0 to sama twarz) i długość. Z przodu wiszą gęsto, bo zakrywają twarz. */
const LOCKS: readonly (readonly [angle: number, long: number])[] = [
  [0.06, 21], [-0.3, 24], [0.38, 23], [-0.64, 27], [0.74, 26], [-1.02, 25], [1.12, 27],
  [-1.5, 29], [1.6, 30], [-2.05, 32], [2.1, 31], [-2.6, 35], [2.65, 34], [3.14, 36],
]
/** Tynk na włosach: numer kosmyka i miejsce na nim (0–1). */
const DUSTED: readonly (readonly [number, number])[] = [[1, 0.44], [4, 0.62], [6, 0.32], [8, 0.7], [11, 0.5], [13, 0.36]]
/** Tynk na sukni: kąt od przodu, wysokość i wielkość plamy. */
const SPLASHES: readonly (readonly [number, number, number])[] = [[0.5, 17, 2.6], [-0.75, 25, 2.1], [1.7, 21, 2.8], [-1.9, 16, 2.4], [2.9, 27, 2.7], [-2.8, 15, 2.2], [-0.25, 13.6, 1.8]]

/** Atak nerwów: co kilka sekund widmo wrzeszczy albo przebiega je tik. */
interface Fit {
  /** Jak szeroko otwarte są usta (0–1). */
  scream: number
  /** Szarpnięcia ciała i głowy, od −1 do 1; co klatkę inne. */
  body: number
  head: number
}

const CALM: Fit = { scream: 0, body: 0, head: 0 }

function fitAt(t: number, show: boolean): Fit {
  const every = show ? 4 : 8.5
  const turn = Math.floor(t / every)
  const now = t - turn * every
  const luck = hash2(turn, 171)
  const frame = Math.round(t * SKETCH_FPS)
  const jolt = (salt: number) => hash2(frame, salt) * 2 - 1
  if (luck < 0.5) {
    // Krzyk: głowa odskakuje w tył, a włosy rozstępują się przed otwartymi ustami.
    const scream = Math.max(0, Math.min(1, now / 0.3, (2 - now) / 0.4))
    return scream > 0 ? { scream, body: jolt(172) * 0.3 * scream, head: jolt(173) * 0.35 * scream } : CALM
  }
  // Tik: seria krótkich szarpnięć, pomiędzy którymi ciało na moment zastyga.
  if (now > 1.5 || (!show && luck > 0.92)) return CALM
  const still = hash2(Math.floor(frame / 2), 174) < 0.3
  return { scream: 0, body: still ? 0 : jolt(175), head: still ? 0.9 : jolt(176) }
}

/** Plama zaschniętego tynku o nierównym brzegu, na powierzchni zwróconej w stronę `out`. */
function plaster(m: Model, at: Vec, out: Vec, size: number, seed: number): void {
  m.along(at, [0, 1, 0], out, () => {
    m.patch(
      Array.from({ length: 6 }, (_, i) => {
        const far = size * (0.7 + hash2(seed, i) * 0.55)
        return [Math.sin(i * 1.047) * far, Math.cos(i * 1.047) * far * 1.15, 0.3] as Vec
      }),
      PLASTER,
    )
  })
}

/** Blizna: rozdarcie, spod którego świeci plazma, zszyte grubą nicią. */
function scar(m: Model, from: Vec, to: Vec): void {
  m.tube([from, add(between(from, to, 0.5), [0.7, 0, 0.3]), to], [0.35, 0.85, 0.3], WOUND, { sides: 4 })
  if (!m.detailed) return
  for (const t of [0.2, 0.5, 0.8]) {
    const [x, y, z] = between(from, to, t)
    m.tube([[x - 1.7, y - 0.5, z + 0.5], [x + 1.9, y + 0.6, z + 0.5]], [0.3], THREAD, { sides: 4 })
  }
}

/** Długie palce zakończone czarnymi paznokciami. `out` to kierunek, w który wskazują. */
function talons(m: Model, at: Vec, out: Vec, open: number): void {
  m.ball(at, [2.3, 2.7, 1.9], PLASMA, 6)
  m.along(at, out, [0, 0, 1], () => {
    for (let i = 0; i < 4; i++) {
      const aside = (i - 1.5) * (0.9 + open * 0.7)
      const long = i === 3 || i === 0 ? 5.6 : 6.8
      m.tube([[aside, 1.2, 0], [aside * 1.5, long * 0.62, 1.2 + open], [aside * 1.6, long, 0.4]], [0.85, 0.7, 0.45], PLASMA, { sides: 4 })
      m.tube([[aside * 1.6, long - 0.2, 0.4], [aside * 1.6, long + 1.9, -0.3]], [0.5, 0.1], CLAW, { sides: 4 })
    }
  })
}

function buildLady(m: Model, { look, stance, candle, gaze = 0, blade: claws = null, pose }: Posed, t: number): void {
  const accent = accentOf(look)
  const awake = pose.shut <= 0.5
  const show = stance === 'show'
  const { scream, body, head } = awake ? fitAt(t, show) : CALM
  // Stopy nigdy nie dotykają ziemi.
  const lift = 1 + (awake ? 5.6 + Math.sin(t * 1.7) * 1.5 : 0) * (1 - Math.max(pose.down, pose.crouch)) - pose.kneel * 17
  const sway = awake ? Math.sin(t * 1.2) * 1.8 : 0
  const lean = (rings: readonly Ring[]): Ring[] => rings.map((ring) => ({ ...ring, x: body * 2.6 * (ring.y / 57) ** 2 + sway * (1 - ring.y / 57) }))
  const shift = body * 2.4

  // Świeca unosi się razem z dłonią, ale nie z ciałem, więc płomień zostaje na swoim miejscu.
  const posed = (side: 1 | -1, calm: Vec) => handOf(pose, side, calm, side < 0 ? [-23, 44, 0] : [20, 62, 1])
  const held = posed(1, [FIGURE_FLAME[0], FIGURE_FLAME[1] - 15.5 - lift, FIGURE_FLAME[2]])

  m.within([0, lift, 0], [0, 0, 0], () => {
    // Gołe stopy zwisają bezwładnie spod postrzępionej sukni.
    for (const side of SIDES) {
      const x = side * 3.7 + sway * 0.9
      const dangle = awake ? Math.sin(t * 1.5 + side) * 0.6 : 0
      m.merged(() => {
        m.tube([[x * 0.95, 19, -0.4], [x, 10.4, -0.8], [x, 6.4, -0.4 + dangle]], [2.5, 2.1, 1.6], PLASMA, { sides: 6 })
        m.ball([x, 5.6, -1 + dangle], [1.7, 1.7, 1.9], PLASMA, 6)
        m.tube([[x, 5.4, 0.2 + dangle], [x + side * 0.2, 2.6, 2.8 + dangle], [x + side * 0.4, 0.4, 4.6 + dangle]], [[1.7, 1.6], [2.2, 1.4], [2, 0.9]], PLASMA, { sides: 6 })
      })
      for (let i = 0; m.detailed && i < 5; i++) m.ball([x + side * (0.4 + (1.6 - i * 0.8) * -1), -0.4 + i * 0.12, 5.2 + dangle - Math.abs(i - 1) * 0.25], [i === 0 ? 0.75 : 0.5, 0.9, 0.6], PLASMA, 5)
    }

    // Suknia: czarna, w głębokich fałdach, z fioletowym klinem z przodu i ogonem.
    const gown = lean(LADY_GOWN)
    m.loft(gown, 16, VELVET, { capped: false })
    const facing = onFront(gown, 0.7)
    m.ribbon([facing(-1.6, 40), facing(-2.8, 31), facing(-3.8, 21), facing(-4.4, 12.5)], [facing(1.6, 40), facing(2.8, 31), facing(3.8, 21), facing(4.4, 14.5)], WINE)
    for (const side of SIDES) m.tube([facing(side * 1.8, 40), facing(side * 3, 31), facing(side * 4, 21), facing(side * 4.7, 13)], [0.55], LACE, { sides: 4 })
    m.ribbon([[-7, 36, -5.6], [-8.6 + sway, 18, -12], [-6 + sway * 2, 5, -18.6]], [[7, 36, -5.6], [8.6 + sway, 18, -12], [4 + sway * 2, 3, -19.4]], VELVET)

    // Plazma ścieka z sukni i rozwiewa się w powietrzu.
    for (let i = 0; m.detailed && awake && i < 6; i++) {
      const angle = i * 1.05 + 0.5
      const [side, ahead] = [Math.sin(angle), Math.cos(angle)]
      const drift = Math.sin(t * 2 + i * 1.9) * 1.6
      m.tube([[side * 11, 13, ahead * 9], [side * 11.6 + drift * 0.5, 8, ahead * 9.4], [side * 11 + drift, 2 - (i % 3) * 1.4, ahead * 9]], [1, 0.7, 0.15], ECTOPLASM, { sides: 4 })
    }

    m.hinge([0, 41, 0], [pose.pitch, 0, pose.roll])
    if (awake && (candle || show)) candleIn(m, held)
    // Gorset z koronką, sznurowaniem i broszą w kolorze gracza.
    const bodice = lean(LADY_BODICE)
    const front = onFront(bodice, 0.5)
    m.loft(bodice, 10, VELVET)
    m.loft([{ y: 40, rx: 7.4, rz: 6.2, x: bodice[0].x }, { y: 43.4, rx: 6.7, rz: 5.7, x: bodice[1].x }], 10, accent)
    for (let i = 0; m.detailed && i < 3; i++) m.tube([front(-1.9, 45 + i * 2.7), front(1.9, 46.6 + i * 2.7)], [0.4], LACE, { sides: 4 })
    m.ribbon([front(-4.6, 55), front(-1.4, 52.4)], [front(-3.4, 56.6), front(0, 54.6)], LACE)
    m.ribbon([front(4.6, 55), front(1.4, 52.4)], [front(3.4, 56.6), front(0, 54.6)], LACE)
    m.ball(front(0, 53.6), [1.4, 1.7, 0.8], accent, 6)

    // Tynk ze ścian, przez które przeszła, i zszyte rozdarcia.
    for (const [angle, y, size] of SPLASHES) {
      const upper = gown.findIndex((ring) => ring.y >= y)
      const [a, b] = [gown[upper - 1], gown[upper]]
      const part = (y - a.y) / (b.y - a.y)
      const wide = (from: number, to: number) => (from + (to - from) * part) * 1.02
      const [side, ahead] = [Math.sin(angle), Math.cos(angle)]
      plaster(m, [(a.x ?? 0) + side * wide(a.rx, b.rx), y, ahead * wide(a.rz, b.rz)], [side, 0.1, ahead], size, Math.round(y * 7))
    }
    plaster(m, front(-4.6, 48.5), [-0.4, 0, 1], 1.5, 5)
    plaster(m, [shift + 7, 55.6, 1.6], [0.8, 0.6, 0.5], 1.9, 9)
    scar(m, facing(5.4, 33), facing(8, 24))
    scar(m, facing(-5, 23), facing(-7.4, 15.6))
    scar(m, front(5, 51), front(2.6, 45.6))

    // Wysoki, gotycki kołnierz i czarne rękawy, które rozszerzają się ku dłoniom.
    m.loft([{ y: 55, rx: 6.6, rz: 5.2, x: shift, z: -0.6 }, { y: 60, rx: 7.8, rz: 6.6, x: shift, z: -1.6 }, { y: 64.4, rx: 10, rz: 8.4, x: shift, z: -3, ragged: 3 }], 12, WINE, { gap: 1.2 })
    const reach = (side: 1 | -1, hand: Vec, out: Vec | null) => {
      const shoulder: Vec = [side * 8.2 + shift, 54.4, 0]
      const elbow = arm(m, side, shoulder, hand, 11.4, [3.3, 2.7, 1.7], VELVET, PLASMA)
      const end = between(elbow, hand, 0.74)
      m.ball(add(shoulder, [side * 0.6, 0.8, 0]), [3.9, 3.5, 3.8], VELVET, 7)
      m.tube([elbow, between(elbow, hand, 0.4), end], [2.9, 3.7, 5], VELVET, { sides: 7 })
      m.ribbon([add(elbow, [0, -1.5, 0]), add(end, [side * -1, -3, 0])], [add(elbow, [side * 0.6, -6, -1.4]), add(end, [side * 1.6 + sway * 0.5, -13.5, -2])], VELVET)
      if (out) talons(m, hand, out, 0.3 + scream * 0.7)
      else fist(m, hand, PLASMA, 2.7)
    }
    if (pose.limp > 0.5) {
      reach(-1, posed(-1, [-13.6, 33.6, 3.6]), [-0.8, -0.2, 0])
      reach(1, posed(1, [13.6, 33.6, 3.6]), [0.6, 0.6, 0])
    } else {
      // W krzyku i na pokaz unosi szpony, a zwykle ręka wisi bezwładnie.
      const up = Math.max(scream, show ? 0.55 : 0)
      const hand = posed(-1, claws ? add(cutAt(claws.swing), [0, -lift, 0]) : [-13.6 - up * 6 + body * 2, 33.6 + up * 19 + body * 2.4, 3.6 + up * 7])
      reach(-1, hand, claws ? between([-0.2, 0.9, 0.5], [0.3, -0.4, 1], claws.swing) : [-0.15 - up * 0.2, -1 + up * 1.7, 0.2 + up * 0.5])
      reach(1, held, null)
    }

    // Szyja i głowa: włosy zakrywają twarz, dopóki nie zacznie krzyczeć.
    m.tube([[shift * 0.95, 56, -0.2], [shift, 62, 0.4]], [2.8, 2.5], PLASMA, { sides: 6 })
    m.within([shift, 60.4 + scream * 0.8, 0.4], [awake ? 0.16 - scream * 0.5 + pose.head : -0.1, (awake ? -gaze * (1 - scream * 0.4) : 0) + head * 0.6, head * 0.38 + (awake ? Math.sin(t * 0.9) * 0.07 : 0.2)], () => {
      const at = onFront(LADY_HEAD, 0.3)
      m.loft(LADY_HEAD, 8, PLASMA)
      if (scream > 0.2) {
        const wide = 1.4 + scream * 1.1
        const deep = scream * 4.6
        m.patch(Array.from({ length: 8 }, (_, i): Vec => add(at(Math.sin(i * 0.785) * wide, 4.2 - deep * 0.3 + Math.cos(i * 0.785) * deep * 0.62), [0, 0, 0.5])), MAW)
        for (const side of SIDES) {
          m.ball(add(at(side * 2.7, 9.6), [0, 0, -0.2]), [1.7, 1.9, 0.8], MAW, 6)
          m.patch([add(at(side * 2.7 - 0.6, 9.2), [0, 0, 1]), add(at(side * 2.7 + 0.6, 9.2), [0, 0, 1]), add(at(side * 2.7, 10.4), [0, 0, 1])], ECTOPLASM)
        }
      }
      // Czapka włosów z przedziałkiem, a z niej długie, sklejone tynkiem kosmyki.
      m.loft([{ y: 1, rx: 7, rz: 6, z: -2.6 }, { y: 9, rx: 7.9, rz: 8, z: -0.6 }, { y: 15.4, rx: 7.7, rz: 8, z: -0.2 }, { y: 19, rx: 4.6, rz: 5, z: -0.5 }], 10, RAVEN, { gap: 0.95 })
      m.loft([{ y: 13, rx: 7.8, rz: 8.1 }, { y: 16.6, rx: 7, rz: 7.4 }, { y: 19.4, rx: 3.6, rz: 4, z: -0.4 }], 10, RAVEN)
      const locks = LOCKS.map(([angle, long], i): Vec[] => {
        const ahead = Math.max(0, Math.cos(angle))
        const fling = scream * ahead * 6.4
        const turned = angle + Math.sign(angle) * scream * ahead * 0.72
        const wind = awake ? Math.sin(t * 1.6 + i * 1.7) * 0.9 - body * 1.4 - head * 1.8 : 0
        const [side, out] = [Math.sin(turned), Math.cos(turned)]
        const point = (far: number, y: number, blown: number): Vec => [side * (far + fling * blown) + wind * blown, y + fling * blown * 0.5, out * (far + fling * blown * 0.7) + 0.2]
        return [point(6.2, 17.2, 0), point(8.2, 11, 0.15), point(8.5, 11 - long * 0.4, 0.5), point(7.5, 11 - long * 0.75, 0.8), point(6.4 + (i % 3), 11 - long, 1)]
      })
      const curtain = () => locks.forEach((points, i) => m.tube(points, [2, i < 7 ? 2.5 : 2.9, 2.3, 1.6, 0.25], i % 4 === 2 ? RAVEN_SHEEN : RAVEN, { sides: 5 }))
      if (m.detailed) curtain()
      else m.merged(curtain)
      for (const [n, along] of DUSTED) {
        const step = Math.min(3, Math.floor(along * 4))
        const [x, y, z] = between(locks[n][step], locks[n][step + 1], along * 4 - step)
        const far = Math.hypot(x, z) || 1
        plaster(m, [x * (1 + 2.3 / far), y, z * (1 + 2.3 / far)], [x / far, 0, z / far], 1.5 + (n % 3) * 0.35, n)
      }
      // Blizny przecinają włosy tam, gdzie zahaczyły o cegły.
      const cut = (n: number, from: number): void => {
        const [x, y, z] = between(locks[n][1], locks[n][2], from)
        const far = Math.hypot(x, z) || 1
        const [ox, oz] = [(x / far) * 2.6, (z / far) * 2.6]
        scar(m, [x + ox - 1.8, y + 1.9, z + oz], [x + ox + 1.8, y - 2.3, z + oz])
      }
      cut(2, 0.5)
      cut(3, 0.9)
      cut(12, 0.6)
      m.tube([[-5.4, 18, 4.6], [-1, 20, 5.4], [4.8, 18.4, 5]], [0.8], accent, { sides: 4 })
    })
  })
}

const BUILD: Record<HeroKind, (m: Model, figure: Posed, t: number) => void> = { kmicic: buildKmicic, szamanka: buildShaman, dama: buildLady }

import type { MonsterKind } from '../game/types.ts'
import { arc, footLift, leanOf, mix, reeling, SIDES } from './anatomy.ts'
import { battleAxe, broadsword, dagger, HELD, keyRing } from './armory.ts'
import type { Rip } from './finisher.ts'
import { add, between, dye, flat, FRINGE, glow, jointOf, Model, onFront, SKETCH_FPS, type Dye, type Lens, type Placement, type RenderOptions, type Ring, type Vec } from './model.ts'
import { hash2, type Surface } from './spray.ts'
import { buildUtopiec, utopiecLurks } from './utopiec.ts'
import { buildZeber, zeberLurks } from './zeber.ts'

// Potwory jako modele 3D. Stoją przodem w stronę osi z, a cios idzie naprawdę do przodu, na gracza.
// Nowy potwór to jedna funkcja lepiąca model i wpis w MONSTERS.

export interface MonsterPose {
  /** 0 – szczęki zamknięte, 1 – szeroko otwarte. */
  jaw: number
  /** Czas w sekundach, porusza oddechem i ogonem. */
  time: number
  /** Cios: 0 – spoczynek, 0,5 – zamach, 1 – po uderzeniu. */
  swipe?: number
  /** Martwy: oczy zgasły. */
  dead?: boolean
  /** 0–1: ogłuszony kręci głową i skacze z nogi na nogę. */
  dizzy?: number
  /** 0–1: jak szeroko boss rozkłada skrzydła. */
  flare?: number
  /** 0–1: boss przebiera łapami (biegnie), szarpią nim drgawki i chłepcze krew z ziemi. */
  run?: number
  fit?: number
  drink?: number
  /** 0–1: boss przypada do ziemi i wpatruje się w ofiarę. */
  rage?: number
  /** Wykończeniówka: co jest oderwane, zgniecione albo lata po komnacie. */
  rip?: Rip
  /** Cięcie na dwoje: pionowe (0) albo poziome (1) i jego miejsce w jednostkach modelu. */
  slice?: { axis: 0 | 1; at: number }
}
/** Ułożenie, z którego lepi się model; rozrywanie przychodzi dopiero potem. */
export type Sculpted = Required<Omit<MonsterPose, 'rip' | 'slice'>>

interface MonsterModel {
  /** Bok jednostki modelu w płytkach lochu. */
  unit: number
  /** Wysokość środka ciała w płytkach – stąd lecą odłamki. */
  middle: number
  /** Wysokość czubka głowy w jednostkach modelu: nad nim krążą gwiazdki ogłuszonego. */
  crown: number
  /** Z krwi i kości: po ciosie tryska krew, a nie odłamki. */
  flesh?: boolean
  build: (m: Model, pose: Sculpted) => void
  /** Same oczy, gdy potwór czai się w ciemności. */
  eyes: (m: Model) => void
}

const model = new Model()

export function drawMonster(target: Surface, lens: Lens, placement: Omit<Placement, 'unit'> & { size?: number }, kind: MonsterKind, pose: MonsterPose, options: RenderOptions = {}, eyesOnly = false): void {
  const { unit, build, eyes } = MONSTERS[kind]
  const { swipe = 0, dead = false, jaw, dizzy = 0, flare = 0, run = 0, fit = 0, drink = 0, rage = 0 } = pose
  const place = { ...placement, unit: unit * (placement.size ?? 1) }
  const depth = Math.max(0.05, (place.x - lens.x) * lens.fx + (place.y - lens.y) * lens.fy)
  model.begin(dead ? 0 : pose.time, (lens.focal / depth) * place.unit)
  // Oddech i kołysanie przeskakują z klatki na klatkę, jak w filmie rysunkowym.
  if (eyesOnly) eyes(model)
  else build(model, { jaw, swipe, dead, flare, run, fit, drink, rage, dizzy: dead ? 0 : dizzy, time: dead ? 0 : Math.floor(pose.time * SKETCH_FPS) / SKETCH_FPS })
  if (pose.slice) model.slice(pose.slice.axis, pose.slice.at, MEAT)
  if (pose.rip) model.tear(pose.rip)
  // Utopiec stoi na dnie kałuży, więc poniżej podłogi już go nie widać.
  if (kind === 'utopiec' && (place.h ?? 0) < 0) model.sink(-place.h! / place.unit / (place.stretch?.[1] ?? 1))
  model.paint(target, lens, place, { fringe: eyesOnly ? undefined : FRINGE, ...options })
}

// ---------- Wspólne kawałki ----------

/** Przekrój rozciętego ciała. */
const MEAT = dye('#ff7a66', '#b81f2a', '#5a0a14')
const BONE = dye('#f6ecd2', '#c8b792', '#7f705c')
const HOLLOW = flat('#120c18')
const PIT = flat('#08050c')
const IRON = dye('#aeb5c2', '#6c7080', '#3c3c4e')
const RUST = dye('#c79a72', '#86593f', '#4d3230')
const GOLD = dye('#ffe58a', '#dba425', '#8a5a1c')
const HIDE = dye('#a86a4c', '#74443a', '#432630')
const WOOD = dye('#b57b48', '#7d4e30', '#4a2c26')

type Glare = readonly [outer: Dye, inner: Dye]
const GOLD_EYES: Glare = [glow('#d9861f'), glow('#fff0a0')]
const COLD_EYES: Glare = [glow('#4f8cff'), glow('#e2efff')]
const RED_EYES: Glare = [glow('#d92b2b'), glow('#ffb45a')]

/** Chwyt broni: gdzie jest dłoń i dokąd biegnie ostrze. */
type Grip = readonly [hand: Vec, up: Vec]
/** Droga dłoni z bronią: spoczynek, zamach nad głowę i cios w gracza. */
function gripAt(swipe: number, [rest, high, low]: readonly [Grip, Grip, Grip]): Grip {
  const [from, to, t] = swipe < 0.5 ? [rest, high, swipe * 2] : [high, low, swipe * 2 - 1]
  return [between(from[0], to[0], t), between(from[1], to[1], t)]
}

function hexagon(at: (x: number, y: number) => Vec, x: number, y: number, wide: number, tall: number, lift = 0): Vec[] {
  return [[-1, 0], [-0.5, -0.9], [0.5, -0.9], [1, 0], [0.5, 0.9], [-0.5, 0.9]].map(([u, v]) => add(at(x + u * wide, y + v * tall), [0, 0, lift]))
}

// ---------- Szkielet ----------

/** Czaszka bez żuchwy; początek układu jest między oczodołami. */
const SKULL: readonly Ring[] = [
  { y: -5.8, rx: 3.7, rz: 3.2, z: 3 },
  { y: -2.6, rx: 4.9, rz: 5, z: 2 },
  { y: 0.4, rx: 6.9, rz: 7, z: 0.4 },
  { y: 4.6, rx: 7.6, rz: 8, z: -0.4 },
  { y: 8.2, rx: 6, rz: 6.6, z: -0.8 },
  { y: 10, rx: 2.4, rz: 2.8, z: -1 },
]
const face = onFront(SKULL, 0.35)

function skullEyes(m: Model, [outer, inner]: Glare): void {
  for (const side of SIDES) {
    m.patch(hexagon(face, side * 2.9, 0.2, 1.5, 1.4, 0.5), outer)
    m.patch(hexagon(face, side * 2.7, 0.3, 0.75, 0.75, 0.8), inner)
  }
}

function skull(m: Model, jaw: number, dead: boolean, eyes: Glare): void {
  m.loft([{ y: -7.4 - jaw * 3, rx: 3, rz: 2.6, z: 2.6 }, { y: -2, rx: 4, rz: 4, z: 1.6 }], 6, HOLLOW)
  // Żuchwa na zawiasie pod uszami.
  m.within([0, -3.4, -0.6], [jaw * 0.62, 0, 0], () => {
    m.loft([{ y: -5.4, rx: 2.8, rz: 2.4, z: 4.8 }, { y: -2.6, rx: 3.9, rz: 3.9, z: 3.8 }], 8, BONE)
    for (const side of SIDES) m.tube([[side * 3.9, -3.2, 3], [side * 4.9, 1.6, 0.2]], [[1.1, 1.5]], BONE, { sides: 4 })
    for (const x of [-2.1, -0.7, 0.7, 2.1]) m.box([x, -2, 7 - Math.abs(x) * 0.5], [0.9, 1.6, 0.9], BONE)
  })
  m.loft(SKULL, 8, BONE)
  for (const side of SIDES) {
    m.patch(hexagon(face, side * 2.95, 0.2, 2.5, 2.3), PIT)
    // Kości jarzmowe i łuki brwiowe.
    m.tube([face(side * 1, 2.9), add(face(side * 3.4, 3.1), [0, 0, 0.6]), face(side * 6, 1.4)], [0.8, 1, 0.6], BONE, { sides: 4 })
    m.tube([face(side * 1.8, -2.9), add(face(side * 4.2, -2.5), [side * 0.5, 0, 0.5]), [side * 6.6, -0.4, 1.4]], [0.7, 1, 0.8], BONE, { sides: 4 })
  }
  m.patch([face(-1, -3), face(1, -3), face(0, -0.4)], PIT)
  for (const x of [-2, -0.7, 0.7, 2]) m.ribbon([face(x - 0.22, -5.8), face(x - 0.22, -4.3)], [face(x + 0.22, -5.8), face(x + 0.22, -4.3)], PIT)
  if (!dead) skullEyes(m, eyes)
}

/** Koścista dłoń zaciśnięta na rękojeści. */
function claw(m: Model, at: Vec, size = 2.3): void {
  m.ball(at, [size, size, size], BONE, 5)
}

/** Ręka szkieletu: dwie kości i staw łokciowy. */
function boneArm(m: Model, side: number, shoulder: Vec, hand: Vec, long = 11): void {
  const elbow = jointOf(shoulder, hand, long, long, [side, -0.5, -0.4])
  m.ball(shoulder, [2.6, 2.5, 2.5], BONE, 6)
  m.tube([shoulder, elbow], [1.5, 1.3], BONE, { sides: 5 })
  m.ball(elbow, [2, 2, 2], BONE, 5)
  m.tube([elbow, hand], [1.4, 1.2], BONE, { sides: 5 })
}

function boneLegs(m: Model, stride: number, dizzy: number, time: number): void {
  for (const side of SIDES) {
    const hip: Vec = [side * 4.4, 31, 0]
    const lift = footLift(side, dizzy, time)
    const foot: Vec = [side * 7, 3 + lift, side * stride]
    const knee = jointOf(hip, foot, 14.6, 14.4, [side * 0.5, 0, 1])
    m.tube([hip, knee], [2, 1.6], BONE, { sides: 5 })
    m.ball(knee, [2.5, 2.4, 2.4], BONE, 6)
    m.tube([knee, foot], [1.7, 1.4], BONE, { sides: 5 })
    m.within([foot[0], lift, foot[2]], [0, side * 0.3, 0], () => {
      m.merged(() => {
        m.tube([[0, 2.2, -2.4], [0, 1.8, 4]], [[2, 1.6], [2.6, 1.3]], BONE, { sides: 5 })
        for (const x of [-1.7, 0, 1.7]) m.tube([[x, 1.3, 3.6], [x * 1.3, 0.9, 8]], [1, 0.6], BONE, { sides: 4 })
      })
    })
  }
  m.loft([{ y: 27.4, rx: 2.4, rz: 2.4 }, { y: 30.4, rx: 6.6, rz: 4.4 }, { y: 34, rx: 7.4, rz: 4.6, z: -0.4 }, { y: 35, rx: 3, rz: 2.6, z: -1 }], 8, BONE)
}

/** Kręgosłup i klatka piersiowa: ciemne wnętrze, a na nim obręcze żeber. */
function ribs(m: Model): void {
  m.tube([[0, 33, -1.4], [0, 42, -2.6], [0, 55, -1.4]], [1.8, 1.7, 1.6], BONE, { sides: 5 })
  m.loft([{ y: 38, rx: 5.6, rz: 3.8 }, { y: 45, rx: 7.4, rz: 5 }, { y: 51, rx: 6.4, rz: 4.2 }], 8, HOLLOW)
  for (let i = 0; i < 4; i++) {
    const y = 50.4 - i * 3.5
    const wide = [7.4, 8.4, 8.4, 7.2][i]
    const around = [-2.5, -1.7, -0.9, -0.25].map((a): Vec => [Math.sin(a) * wide, y - (1 + Math.cos(a)) * 0.9, Math.cos(a) * wide * 0.68])
    m.tube(around, [0.95], BONE, { sides: 4 })
    m.tube(around.map(([x, up, z]): Vec => [-x, up, z]).reverse(), [0.95], BONE, { sides: 4 })
  }
  m.tube([[0, 51, 4.9], [0, 40.6, 5.6]], [[1.5, 0.8], [1.1, 0.7]], BONE, { sides: 4 })
  m.tube([[-9.6, 52.6, 0], [0, 51.6, 4], [9.6, 52.6, 0]], [1.4], BONE, { sides: 5 })
}

// ---------- Klucznik ----------

const ROBE = dye('#64507c', '#382a4c', '#1d142c')
const LINING = flat('#0c0812')
const STOLE = dye('#a84a56', '#6d2636', '#3a1424')

const KEEPER_GRIPS: readonly [Grip, Grip, Grip] = [
  [[15, 33, 8], [0.05, 1, 0.1]],
  [[17, 62, 2], [-0.7, 0.4, 0.6]],
  [[-4, 40, 19], [0.5, 0.5, -0.8]],
]
const KEEPER_HEAD: Vec = [0, 61.5, 2]

/** Szkielet klucznik: ciemna szata z kapturem i ciężki pęk kluczy na żelaznym kółku. */
function buildKeeper(m: Model, { jaw, swipe, dead, dizzy, time }: Sculpted): void {
  const sway = Math.sin(time * 1.8)
  // Szata rozszerza się ku ziemi i kończy strzępami.
  m.loft([
    { y: 0.6, rx: 17, rz: 14.6, folds: 0.12, ragged: 3.4 },
    { y: 14, rx: 13.6, rz: 11.6, folds: 0.09, x: sway * 0.4 },
    { y: 33, rx: 10.4, rz: 8.4, folds: 0.05, x: sway * 0.3 },
    { y: 36, rx: 10, rz: 7.8 },
  ], 14, ROBE)
  m.bent([0, 34, 0], [leanOf(swipe), 0, sway * 0.02], () => {
    m.loft([{ y: 34, rx: 9.8, rz: 7.6 }, { y: 46, rx: 11.4, rz: 7.8 }, { y: 53, rx: 11, rz: 7 }, { y: 57, rx: 6, rz: 5 }], 10, ROBE)
    // Czerwona stuła ze złotymi klamrami i sznur w pasie.
    for (const side of SIDES) {
      m.ribbon([[side * 2, 54, 7.4], [side * 2.2, 44, 8.6], [side * 2.4, 33, 9.4]], [[side * 5.4, 54, 6.4], [side * 6, 44, 7.6], [side * 6.4, 33, 8.4]], STOLE)
      m.ribbon([[side * 2.4, 33, 9.4], [side * 3.4 + sway * 0.4, 22, 12]], [[side * 6.4, 33, 8.4], [side * 7.6 + sway * 0.4, 22, 11]], STOLE)
      m.patch([[side * 3, 24.4, 12.3], [side * 7.2, 24.4, 11.3], [side * 7.6 + sway * 0.4, 22, 11.4], [side * 3.4 + sway * 0.4, 22, 12.4]], GOLD)
    }
    m.loft([{ y: 34, rx: 10.8, rz: 8.8 }, { y: 36.6, rx: 10.7, rz: 8.7 }], 10, GOLD)

    m.within(KEEPER_HEAD, reeling([0, 0, dead ? 0.2 : sway * 0.03], dizzy, time), () => skull(m, jaw, dead, GOLD_EYES))
    // Kaptur: z przodu otwarty, w środku czarny.
    const hood: readonly Ring[] = [
      { y: 53, rx: 9.4, rz: 8 },
      { y: 60, rx: 10.6, rz: 9.8 },
      { y: 68, rx: 10, rz: 10.4, z: -0.4 },
      { y: 74, rx: 6, rz: 8, z: -1.6 },
      { y: 78, rx: 1.4, rz: 2.6, z: -5.6 },
    ]
    m.loft(hood.map((ring) => ({ ...ring, rx: ring.rx * 0.93, rz: ring.rz * 0.93 })), 10, LINING, { gap: 0.7 })
    m.loft(hood, 10, ROBE, { gap: 0.7 })
    const edge = hood.map(({ y, rx, rz, z = 0 }): Vec => [Math.sin(0.94) * rx, y, z + Math.cos(0.94) * rz])
    m.tube([...edge, ...edge.map(([x, y, z]): Vec => [-x, y, z]).reverse()], [1.3], ROBE, { sides: 4 })

    // Lewa, koścista dłoń sięga po gracza.
    const grab: Vec = [-15 + sway, 38 + sway, 13 + arc(swipe) * 4]
    sleeve(m, -1, [-10, 51, 0], grab)
    for (const [i, x] of [-2.6, -0.9, 0.9, 2.6].entries()) {
      const knuckle = add(grab, [x, 1.4, 4])
      m.tube([add(grab, [x * 0.6, 0, 1]), knuckle, add(knuckle, [x * 0.35, -1.8 - (i % 2), 4.4])], [0.9, 0.8, 0.4], BONE, { sides: 4 })
    }
    const [hand, up] = gripAt(swipe, KEEPER_GRIPS)
    sleeve(m, 1, [10, 51, 0], hand)
    m.along(hand, add(up, [Math.sin(time * 3.1) * 0.1, 0, 0]), [0, 0.1, 1], () => keyRing(m))
    claw(m, hand, 2.8)
  })
}

/** Szeroki rękaw: rozszerza się przy nadgarstku, a z niego wystaje kość. */
function sleeve(m: Model, side: number, shoulder: Vec, hand: Vec): void {
  const elbow = jointOf(shoulder, hand, 12, 12, [side, -0.6, -0.3])
  const cuff = between(elbow, hand, 0.68)
  m.tube([elbow, hand], [1.4, 1.2], BONE, { sides: 5 })
  m.merged(() => {
    m.ball(shoulder, [4.8, 4.4, 4.6], ROBE, 6)
    m.tube([shoulder, elbow], [4.4, 4.2], ROBE, { sides: 6 })
    m.tube([elbow, cuff], [4.2, 5.8], ROBE, { sides: 6 })
  })
  const mouth = add(cuff, between([0, 0, 0], add(hand, elbow, -1), 0.02))
  m.tube([cuff, mouth], [5, 5], LINING, { sides: 6 })
}

// ---------- Szkielet z mieczem ----------

const CAPE = dye('#b8424a', '#74222e', '#3f1220')
const MAIL = dye('#a3a9b8', '#61667a', '#34374a')

const SWORD_GRIPS: readonly [Grip, Grip, Grip] = [
  [[16, 34, 8], [0.42, 0.9, 0.3]],
  [[15, 64, 1], [0.35, 0.8, -0.55]],
  [[-3, 38, 19], [-0.8, -0.18, 0.75]],
]
const SWORDSMAN_HEAD: Vec = [0, 62, 1.4]

/** Szkielet z mieczem: zardzewiały hełm, strzęp płaszcza i okrągła tarcza. */
function buildSwordsman(m: Model, { jaw, swipe, dead, dizzy, time }: Sculpted): void {
  const sway = Math.sin(time * 2.2)
  boneLegs(m, 1.6, dizzy, time)
  m.bent([0, 32, 0], [leanOf(swipe), -0.18 + 0.4 * swipe, sway * 0.02], () => {
    // Podarty płaszcz na plecach.
    const drift = sway * 1.4
    for (const [i, x] of [-9, -3, 3].entries()) {
      const low = 12 + (i % 2) * 6
      m.ribbon([[x, 53, -5.4], [x * 1.2, 34, -9], [x * 1.45 + drift, low + 3, -12.6]], [[x + 6, 53, -5.4], [(x + 6) * 1.2, 34, -9], [(x + 6) * 1.45 + drift, low, -12.6]], CAPE)
    }
    ribs(m)
    // Resztki kolczugi, pas i naramienniki.
    m.loft([{ y: 43.6, rx: 9.2, rz: 6.6, ragged: 3.4 }, { y: 49, rx: 9.8, rz: 7 }, { y: 53.6, rx: 9.4, rz: 6 }, { y: 55.4, rx: 4.6, rz: 3.8 }], 12, MAIL)
    m.loft([{ y: 32.6, rx: 7.8, rz: 5.8 }, { y: 35.6, rx: 7.6, rz: 5.6 }], 8, HIDE)
    m.box([0, 34, 5.6], [3.6, 3.6, 1.6], GOLD)

    m.within(SWORDSMAN_HEAD, reeling([0, 0.12, dead ? 0.24 : sway * 0.03], dizzy, time), () => {
      skull(m, jaw, dead, COLD_EYES)
      m.loft([{ y: 3.4, rx: 8.6, rz: 9 }, { y: 7.6, rx: 8.2, rz: 8.6, z: -0.4 }, { y: 11.6, rx: 5.4, rz: 5.8, z: -0.6 }, { y: 14.6, rx: 1, rz: 1, z: -0.8 }], 8, RUST)
      m.loft([{ y: 2.4, rx: 9.2, rz: 9.6 }, { y: 4.4, rx: 9.2, rz: 9.6 }], 8, IRON)
      m.tube([[0, 4, 9.4], [0, -2.4, 8.8]], [[1.2, 0.7], [0.9, 0.6]], IRON, { sides: 4 })
      for (const side of SIDES) m.ribbon([[side * 8.4, 3, 1.8], [side * 7, -4, 3.4]], [[side * 8, 3, -3.4], [side * 7, -3, -1.6]], RUST)
    })

    // Tarcza na lewym przedramieniu.
    const guard: Vec = [-15 + swipe * 2, 39 + sway * 0.6 + arc(swipe) * 5, 9]
    boneArm(m, -1, [-9.8, 52, 0], guard)
    m.ball([-10, 53, 0], [4.4, 3.4, 4.2], RUST, 6)
    m.along(add(guard, [-0.6, 0, 2]), [-0.24, 0.08, 1], [0, 1, 0], () => {
      m.loft([{ y: -1, rx: 11, rz: 11 }, { y: 0.8, rx: 11, rz: 11 }], 10, IRON)
      m.loft([{ y: 0.4, rx: 9.6, rz: 9.6 }, { y: 1.6, rx: 8.8, rz: 8.8 }], 10, WOOD)
      for (const x of [-5.2, 0, 5.2]) m.ribbon([[x - 0.35, 1.9, -7.6 + Math.abs(x) * 0.25], [x - 0.35, 1.9, 7.6 - Math.abs(x) * 0.25]], [[x + 0.35, 1.9, -7.6 + Math.abs(x) * 0.25], [x + 0.35, 1.9, 7.6 - Math.abs(x) * 0.25]], HOLLOW)
      m.ball([0, 1.8, 0], [3.2, 2.4, 3.2], IRON, 6)
    })

    const [hand, up] = gripAt(swipe, SWORD_GRIPS)
    m.along(hand, up, [0, 0.2, 1], () => broadsword(m))
    boneArm(m, 1, [9.8, 52, 0], hand)
    m.ball([10, 53, 0], [4.4, 3.4, 4.2], RUST, 6)
    claw(m, hand, 2.6)
  })
}

// ---------- Topornik ----------

const PELT = dye('#a07f58', '#5f4733', '#33251e')
const HORN = dye('#fff3d4', '#cdb98f', '#7c674e')

const AXE_GRIPS: readonly [Grip, Grip, Grip] = [
  [[14, 42, 10], [0.6, 0.86, 0.12]],
  [[13, 65, 4], [0.34, 0.82, -0.5]],
  [[-2, 42, 21], [-0.62, 0.04, 0.8]],
]
const AXEMAN_HEAD: Vec = [0, 63.5, 3]

/** Topornik: najcięższy ze szkieletów, w rogatym hełmie i futrze, z toporem na długim drzewcu. */
function buildAxeman(m: Model, { jaw, swipe, dead, dizzy, time }: Sculpted): void {
  const sway = Math.sin(time * 1.6)
  boneLegs(m, -1.6, dizzy, time)
  // Skórzany fartuch.
  for (const way of [1, -1]) {
    m.ribbon([[-7, 35, way * 5.6], [-8.6 + sway * 0.6, 16, way * 8.4]], [[0, 35, way * 6.6], [0.4 + sway * 0.6, 13, way * 9.6]], HIDE)
    m.ribbon([[0, 35, way * 6.6], [0.4 + sway * 0.6, 14, way * 9.6]], [[7, 35, way * 5.6], [8.8 + sway * 0.6, 17, way * 8.4]], HIDE)
  }
  m.bent([0, 32, 0], [leanOf(swipe), 0.22 - 0.3 * swipe, sway * 0.02], () => {
    ribs(m)
    // Napierśnik z grzbietem pośrodku i szeroki pas.
    m.loft([{ y: 36, rx: 8.2, rz: 6.4 }, { y: 45, rx: 10, rz: 7.6 }, { y: 52, rx: 9.6, rz: 6.6 }, { y: 54.6, rx: 5, rz: 4 }], 10, IRON)
    m.tube([[0, 51.6, 7], [0, 45, 8], [0, 37, 6.8]], [[1, 0.8]], IRON, { sides: 4 })
    m.loft([{ y: 32.4, rx: 9, rz: 7 }, { y: 36.4, rx: 8.8, rz: 6.8 }], 10, HIDE)
    m.ball([0, 34.4, 7], [2.8, 2.8, 1.4], GOLD, 6)

    m.within(AXEMAN_HEAD, reeling([0.06, -0.14, dead ? 0.24 : sway * 0.03], dizzy, time), () => {
      skull(m, jaw, dead, RED_EYES)
      m.loft([{ y: 3.2, rx: 9, rz: 9.4 }, { y: 8, rx: 8.4, rz: 8.8, z: -0.4 }, { y: 12.4, rx: 5, rz: 5.4, z: -0.6 }, { y: 14.4, rx: 1.2, rz: 1.2, z: -0.8 }], 8, IRON)
      m.loft([{ y: 2.4, rx: 9.6, rz: 10 }, { y: 4.8, rx: 9.5, rz: 9.9 }], 8, RUST)
      for (const side of SIDES) {
        m.ball([side * 8.6, 6.8, 0], [2.6, 3, 3], RUST, 6)
        m.tube([[side * 8.6, 6.8, 0], [side * 14.6, 7.4, 1.6], [side * 18.6, 12.4, 3.4], [side * 18.4, 20, 4]], [2.8, 2.5, 1.7, 0.2], HORN, { sides: 6 })
      }
    })

    const [hand, up] = gripAt(swipe, AXE_GRIPS)
    m.along(hand, up, [0, 0.2, 1], () => battleAxe(m), 0.8)
    // Obie ręce na drzewcu: druga chwyta je niżej.
    const low = add(hand, up, -11)
    boneArm(m, -1, [-10.6, 52, 1], low, 12.4)
    boneArm(m, 1, [10.6, 52, 0], hand, 12)
    claw(m, low, 2.9)
    claw(m, hand, 2.9)
    // Futro na barkach.
    m.loft([
      { y: 45.6, rx: 15.4, rz: 10.6, folds: 0.16, ragged: 3.6 },
      { y: 52, rx: 14.4, rz: 9.8, folds: 0.08 },
      { y: 56.6, rx: 10, rz: 8, folds: 0.05 },
      { y: 58, rx: 5.4, rz: 5 },
    ], 16, PELT)
  })
}

// ---------- Szczur ----------

const COAT = dye('#8f7b68', '#594a43', '#30272a')
const MANE = dye('#64544b', '#3a2f2f', '#1f191d')
const BELLY = dye('#d9c3a0', '#a68b6e', '#6b5548')
const RAW = dye('#f5b3b6', '#cf7284', '#863f58')
const TOOTH = dye('#ffffff', '#eadfae', '#a08a58')
const TONGUE = dye('#f08a84', '#c2464e', '#7a2234')

const RAT_GRIPS: readonly [Grip, Grip, Grip] = [
  [[15, 24, 15], [0.42, 0.8, 0.5]],
  [[17, 46, 9], [0.3, 0.8, -0.5]],
  [[-5, 28, 27], [-0.75, -0.16, 0.75]],
]
const RAT_BODY: readonly Ring[] = [
  { y: 5, rx: 8, rz: 7, z: -4 },
  { y: 13, rx: 12, rz: 11, z: -3 },
  { y: 25, rx: 13, rz: 12, z: -1 },
  { y: 35, rx: 11, rz: 10, z: 2.6 },
  { y: 41, rx: 6, rz: 6, z: 6 },
]
const BELLY_ROWS = [[8, 0.7], [13, 0.96], [25, 1], [35, 0.84], [37.6, 0.4]] as const
const RAT_HEAD: Vec = [0, 42, 10]
/** Miejsce oka na pochylonym czole. */
const ratEye = (side: number, out: number): Vec => [side * (4.6 + out * 0.4), 4.4 + out * 0.5, 7 + out * 0.8]

function ratEyes(m: Model): void {
  for (const side of SIDES) {
    m.ball(ratEye(side, 0.6), [2.5, 1.9, 1.8], RED_EYES[0], 6)
    m.ball(ratEye(side, 1.9), [1.2, 1.1, 1], RED_EYES[1], 5)
  }
}

/** Zgarbiony szczur na dwóch łapach, w każdej dłoni ma sztylet. */
function buildRat(m: Model, { jaw, swipe, dead, dizzy, time }: Sculpted): void {
  const breath = Math.sin(time * 5) * 0.6
  const whip = Math.sin(time * 4)
  // Łysy ogon wije się za plecami.
  m.tube(
    [[0, 9, -12], [8, 5, -20], [20, 5 + whip, -23], [28, 12 + whip, -21], [31 + whip, 22, -19], [28 + whip * 3, 31, -18], [31 + whip * 4, 37, -18]],
    [2.8, 2.5, 2.1, 1.7, 1.3, 0.9, 0.3],
    RAW,
    { sides: 5 },
  )
  for (const side of SIDES) {
    m.merged(() => {
      m.ball([side * 9, 12, -1], [6, 8, 8], COAT, 6)
      m.tube([[side * 10, 9, 4], [side * 10, 3, -1]], [3.4, 2.4], COAT, { sides: 5 })
    })
    m.within([side * 10, footLift(side, dizzy, time), -1], [0, side * 0.3, 0], () => {
      m.merged(() => {
        m.tube([[0, 1.8, -2], [0, 1.6, 7]], [[2.2, 1.7], [3.2, 1.3]], RAW, { sides: 5 })
        for (const x of [-2.4, 0, 2.4]) m.tube([[x, 1.5, 6], [x * 1.3, 1.2, 10.4]], [1.2, 0.9], RAW, { sides: 4 })
      })
      for (const x of [-2.4, 0, 2.4]) m.tube([[x * 1.3, 1.3, 10], [x * 1.4, 0.5, 13]], [0.8, 0.2], TOOTH, { sides: 4 })
    })
  }
  m.bent([0, 10, -2], [leanOf(swipe) * 0.8, 0, whip * 0.015], () => {
    const body = RAT_BODY.map((ring) => ({ ...ring, rx: ring.rx + breath * 0.5, rz: ring.rz + breath * 0.5 }))
    const front = onFront(body, 0.4)
    m.loft(body, 10, COAT)
    // Jasny brzuch: trzy pasy, które układają się na ściankach ciała.
    m.merged(() => {
      for (const [from, to] of [[-6.6, -4], [-4, 4], [4, 6.6]]) {
        m.ribbon(BELLY_ROWS.map(([y, wide]) => front(from * wide, y)), BELLY_ROWS.map(([y, wide]) => front(to * wide, y)), BELLY)
      }
    })
    // Zjeżona grzywa na garbie.
    for (const [y, z] of [[40, -1], [36, -7], [30, -11], [23, -13.4], [16, -13.4]]) {
      for (const x of [-4.4, 0, 4.4]) m.tube([[x, y - 2, z + 3.4 + Math.abs(x) * 0.2], [x * 1.5, y + 4 - Math.abs(x) * 0.3, z - 3.4]], [2.6, 0.2], MANE, { sides: 4 })
    }
    // Skórzany pas przez pierś i drugi w talii.
    m.tube([front(-9, 33), add(front(-2, 27), [0, 0, 0.6]), add(front(5, 20), [0, 0, 0.6]), front(10.6, 15)], [[1.7, 0.8]], HIDE, { sides: 4, front: [0, 0, 1] })
    m.loft([{ y: 11.6, rx: 12.6, rz: 11.8, z: -3 }, { y: 14.6, rx: 13, rz: 12, z: -2.8 }], 10, HIDE)
    m.box([0, 13.2, 9.2], [4, 3.6, 1.6], GOLD)

    m.within(add(RAT_HEAD, [0, breath * 0.6, 0]), reeling([0.24 - jaw * 0.16, whip * 0.05, dead ? 0.3 : 0], dizzy, time), () => ratHead(m, jaw, dead))

    const arms = (side: 1 | -1, [hand, up]: Grip) => {
      const shoulder: Vec = [side * 10, 34, 4]
      const elbow = jointOf(shoulder, hand, 10, 10.4, [side, -0.7, -0.4])
      m.along(hand, up, [0, 0.2, 1], () => dagger(m))
      m.merged(() => {
        m.ball(shoulder, [4.8, 4.8, 4.8], COAT, 6)
        m.tube([shoulder, elbow], [4, 3], COAT, { sides: 6 })
        m.tube([elbow, between(elbow, hand, 0.75)], [3, 2.6], COAT, { sides: 6 })
      })
      m.ball(hand, [2.9, 2.8, 2.9], RAW, 6)
    }
    const [[x, y, z], [ux, uy, uz]] = gripAt(Math.min(0.3, swipe), RAT_GRIPS)
    arms(-1, [[-x, y - breath, z], [-ux, uy, uz]])
    arms(1, gripAt(swipe, RAT_GRIPS))
  })
}

function ratHead(m: Model, jaw: number, dead: boolean): void {
  // Uszy jak żagle: ciemne z tyłu, różowe w środku; jedno ma złoty kolczyk.
  for (const side of SIDES) {
    m.within([side * 8, 6.6, -1.6], [-0.16, side * 0.34, -side * 0.34], () => {
      m.ball([0, 4.6, 0], [5.4, 6.6, 1.3], MANE, 7)
      m.ball([0, 4.4, 0.9], [3.7, 4.8, 1], RAW, 7)
      if (side > 0) m.tube([[3, 0.4, 1], [4.6, -0.8, 1.6], [4.4, -2.8, 1.6], [2.8, -2.4, 1.2]], [0.6], GOLD, { sides: 4, closed: true })
    })
  }
  // Żuchwa z dolnymi siekaczami i językiem.
  m.within([0, -2.4, 1], [0.1 + jaw * 0.6, 0, 0], () => {
    m.along([0, 0, 0], [0, 0, 1], [0, 1, 0], () => m.loft([{ y: -1, rx: 5.4, rz: 2.2, z: -1.4 }, { y: 8, rx: 3.6, rz: 1.7, z: -1.2 }, { y: 13.4, rx: 1.8, rz: 1.2, z: -1 }], 6, MANE))
    m.ribbon([[-3.8, 0.7, 1], [-2.6, 0.5, 8], [-1.2, 0.4, 12.4]], [[3.8, 0.7, 1], [2.6, 0.5, 8], [1.2, 0.4, 12.4]], TONGUE)
    for (const side of SIDES) m.box([side * 0.8, 1.6, 12.6], [1.2, 3.4, 0.9], TOOTH, 0.6)
  })
  m.loft([{ y: -4.6, rx: 4, rz: 5, z: 3 }, { y: -1, rx: 5, rz: 6, z: 3.4 }], 6, HOLLOW)
  // Czaszka zwężająca się w długi pysk: przekroje leżą jeden przed drugim.
  m.along([0, 0, 0], [0, 0, 1], [0, 1, 0], () => {
    m.loft([
      { y: -7, rx: 5.6, rz: 5.6, z: 0.6 },
      { y: -1, rx: 9.2, rz: 8, z: 1.4 },
      { y: 5, rx: 8.4, rz: 6.6, z: 1.2 },
      { y: 12, rx: 5, rz: 4, z: 0.2 },
      { y: 17.4, rx: 2.9, rz: 2.5, z: -0.2 },
    ], 8, COAT)
  })
  m.ball([0, 0.9, 18], [2, 1.7, 1.6], RAW, 6)
  for (const side of SIDES) {
    // Policzki, długie siekacze i wąsy.
    m.tube([[side * 7, -1.4, 3], [side * 11.4, -3.6, -1]], [3, 0.2], MANE, { sides: 4 })
    m.box([side * 0.9, -4.2, 15.8], [1.5, 5.4, 1], TOOTH, 1.1)
    for (const y of [1, -1.6]) m.tube([[side * 3, -0.6, 14], [side * 13, y * 2, 12]], [0.15], TOOTH, { sides: 4 })
    if (dead) m.tube([ratEye(side, 0.2), add(ratEye(side, 0.6), [side * 2.4, 0.6, -1.6])], [0.7], HOLLOW, { sides: 4 })
    else m.ball(ratEye(side, 0), [3.2, 2.5, 2], HOLLOW, 6)
    // Zmarszczone, wściekłe brwi.
    m.tube([[side * 8.4, 9, 4.4], [side * 1.6, 5.4, 9.6]], [[1.5, 1.5], [1.2, 1.2]], MANE, { sides: 4 })
  }
  if (!dead) ratEyes(m)
}

// ---------- Ciało: krew, kości na wierzchu i długie dłonie ----------

const GORE = dye('#d8473f', '#8c1a24', '#430c18')
const BLOOD = dye('#ff6a55', '#c2222c', '#6a0f1c')
const RIB = dye('#f3dcc6', '#bb9382', '#6f3d3d')
const NAIL = dye('#a89a86', '#4f4640', '#231e20')

/** Strzępy i strużki krwi: wiszą z punktu `from` i kołyszą się na boki. */
function strand(m: Model, from: Vec, long: number, sway: number, thick = 0.8, material: Dye = BLOOD): void {
  m.tube([from, add(from, [sway * 0.4, -long * 0.55, 0.4]), add(from, [sway, -long, 0])], [thick, thick * 0.8, 0.15], material, { sides: 4 })
}

/** Kropla, która wzbiera, odrywa się i spada; `luck` przesuwa ją w czasie. */
function drip(m: Model, from: Vec, floor: number, time: number, luck: number): void {
  const age = (time * 0.7 + luck) % 1
  const y = from[1] - Math.max(0, age - 0.3) ** 2 * 2 * Math.max(8, from[1] - floor)
  if (y > floor) m.ball([from[0], y, from[2]], [0.8, 1.5, 0.8], BLOOD, 5)
}

interface HandShape {
  size: number
  /** Jak szeroko rozchodzą się palce i jak mocno są zgięte (0–1). */
  spread: number
  curl: number
  skin: Dye
  /** Ostatni człon palca: skóra albo krew. */
  tips?: Dye
}

/** Koścista dłoń o długich palcach. Palce idą od nadgarstka w kierunku `down`, a wierzch dłoni patrzy na `front`. */
function longHand(m: Model, wrist: Vec, down: Vec, front: Vec, { size, spread, curl, skin, tips = skin }: HandShape): void {
  m.along(wrist, [-down[0], -down[1], -down[2]], front, () => {
    m.tube([[0, 1, 0], [0, -3.4, 0.4], [0, -5.4, 0.3]], [[1.5, 1.2], [2.9, 1.4], [2.7, 1.2]], skin, { sides: 6 })
    for (const [i, x] of [-2.4, -0.8, 0.8, 2.4].entries()) {
      const long = [0.86, 1, 0.98, 0.8][i]
      const open = x * (1 + spread * 1.1)
      const knuckle: Vec = [x, -5.2, 0.9]
      const joint: Vec = [mix(x, open, 0.6), -5.2 - 4.4 * long, 2.4 - curl * 0.6]
      const tip: Vec = [open, joint[1] - 4.4 * long * (1 - curl * 0.55), 1.8 - curl * 4.2]
      m.tube([knuckle, joint], [1.05, 0.85], skin, { sides: 5 })
      m.ball(joint, [1.15, 1.15, 1.15], skin, 5)
      m.tube([joint, tip], [0.85, 0.7], tips, { sides: 5 })
      m.tube([tip, add(tip, [open * 0.05, -2.8 + curl, -0.6 - curl * 2])], [0.8, 0.1], NAIL, { sides: 4 })
    }
    m.tube([[2, -1.8, 0], [4.6 + spread, -4.4, 1], [5.2 + spread * 2, -8, 0.6]], [1.1, 0.95, 0.75], skin, { sides: 5 })
    m.tube([[5.2 + spread * 2, -8, 0.6], [5.2 + spread * 2, -10.6, -0.4]], [0.75, 0.1], NAIL, { sides: 4 })
  }, size)
}

// ---------- Młody bies ----------

const FUR = dye('#93806f', '#584a43', '#2b2427')
const SHAG = dye('#b8a48e', '#75655a', '#3a3032')
const ANTLER = dye('#7d747c', '#433d48', '#211d28')
const MUZZLE = dye('#7a6558', '#463936', '#241d20')
/** Dłoń obdarta ze skóry. */
const FLAYED = dye('#a8413c', '#66202a', '#331018')
const FANG = dye('#fff6dc', '#dccb9f', '#8f7850')

const BIES_HEAD: Vec = [0, 45, 25]
/** O tyle bies pochyla łeb, jak łoś przed szarżą. */
const BIES_BOW = 0.16
/** Prawa łapa: palce na ziemi, zamach nad łeb i cios w gracza. */
const BIES_PAW: readonly [Vec, Vec, Vec] = [[27, 11, 17], [27, 64, 10], [0, 32, 36]]
/** Grzbiet od zadu do karku: bies jest zgarbiony i pochylony do przodu. */
const BIES_SPINE: readonly Vec[] = [[0, 25, -19], [0, 38, -17], [0, 51, -9], [0, 52, 2], [0, 47, 13]]
const BIES_GIRTH = [8, 12.6, 17, 16, 9] as const
const biesEye = (side: number, out: number): Vec => [side * (4.7 + out * 0.5), 2.6 + out * 0.2, 5.4 + out]

function biesEyes(m: Model): void {
  for (const side of SIDES) {
    m.ball(biesEye(side, 0.5), [1.9, 1.5, 1.5], GOLD_EYES[0], 6)
    m.ball(biesEye(side, 1.6), [0.9, 0.9, 0.8], GOLD_EYES[1], 5)
  }
}

/** Młody bies: poroże łosia, kudłaty garb i rozdarta pierś, z której sterczą żebra. Opiera się na długich, obdartych do kości łapach. */
function buildBies(m: Model, { jaw, swipe, dead, dizzy, time }: Sculpted): void {
  const breath = Math.sin(time * 3.4) * 0.7
  const sway = Math.sin(time * 2.6)
  // Tylne nogi: kudłate uda, a niżej chude, gołe golenie.
  for (const side of SIDES) {
    const lift = footLift(side, dizzy, time)
    const hip: Vec = [side * 9, 26, -15]
    const hock: Vec = [side * 13, 8 + lift, -17]
    const knee = jointOf(hip, hock, 13, 13, [side * 0.8, 0, 1])
    m.merged(() => {
      m.ball(hip, [7, 9, 8], FUR, 7)
      m.tube([hip, knee], [7, 4.6], FUR, { sides: 7 })
    })
    m.tube([knee, hock, [side * 13.4, 1.4 + lift, -12]], [2.6, 1.7, 1.9], MUZZLE, { sides: 5 })
    for (const x of [-3, 0, 3]) m.tube([add(knee, [x, 2, 0]), add(knee, [x * 1.3, -7, -1])], [2.8, 0.2], SHAG, { sides: 4 })
    m.tube([[side * 13.4, 1.4 + lift, -13], [side * 14.4, 1.2 + lift, -6]], [[2.4, 1.6], [3, 1]], MUZZLE, { sides: 5 })
  }

  m.bent([0, 20, -12], [leanOf(swipe) * 0.9, 0, sway * 0.012], () => {
    m.tube(BIES_SPINE, BIES_GIRTH.map((girth) => girth + breath * 0.6), FUR, { sides: 9 })
    // Kudły: na grzbiecie stoją dęba, a po bokach opadają.
    for (const [row, [, y, z]] of BIES_SPINE.entries()) {
      const girth = BIES_GIRTH[row]
      for (const turn of [-1.7, -1.2, -0.72, -0.24, 0.24, 0.72, 1.2, 1.7]) {
        const out = (far: number, down: number): Vec => [Math.sin(turn) * girth * far, y + Math.cos(turn) * girth * far - down, z - far * 3.4]
        const tuft = row * 3 + Math.round(turn * 4) + 20
        const long = 1.55 + (tuft % 4) * 0.16
        m.tube([out(0.82, 0), out(1.16, 0.2), out(long, Math.abs(turn) ** 2 * 3.4)], [4.8, 3.6, 0.2], tuft % 3 === 0 ? FUR : SHAG, { sides: 4 })
      }
    }

    // Kołnierz z kudłów wokół karku i barków, widoczny od przodu.
    for (const turn of [-2, -1.6, -1.25, -0.9, -0.55, -0.2, 0.2, 0.55, 0.9, 1.25, 1.6, 2]) {
      const wild = Math.round(turn * 5) + 11
      const out = (far: number, z: number, down = 0): Vec => [Math.sin(turn) * 17 * far, 49 + Math.cos(turn) * 13 * far - down, z]
      m.tube([out(0.62, 9), out(1.04, 9.6), out(1.4 + (wild % 3) * 0.14, 6, Math.abs(turn) * 3)], [4, 3.2, 0.15], wild % 2 ? SHAG : FUR, { sides: 4 })
    }

    // Rozdarta pierś: mokre wnętrze, łuki żeber i zwisające strzępy.
    m.loft([{ y: 18, rx: 5, rz: 5, z: -2 }, { y: 26, rx: 10.4, rz: 8, z: 3 + breath * 0.4 }, { y: 35, rx: 12, rz: 8.4, z: 8 }, { y: 42, rx: 10, rz: 6, z: 11 }], 9, GORE)
    m.loft([{ y: 25, rx: 4, rz: 2.6, z: 9.4 }, { y: 32, rx: 5.4, rz: 3, z: 14 }, { y: 38, rx: 4.6, rz: 2, z: 16 }], 7, HOLLOW)
    for (let i = 0; i < 5; i++) {
      const y = 41 - i * 4.4
      const wide = [11.4, 13.4, 13.6, 12.2, 9.4][i]
      const deep = [16, 17, 15.6, 13, 9][i] + breath * 0.5
      for (const side of SIDES) {
        // Każde żebro jest złamane w innym miejscu.
        const end = 2.2 + ((i * 2 + (side > 0 ? 1 : 0)) % 3) * 1.7
        m.tube([[side * wide, y, deep - 13], [side * wide * 1.04, y - 1.6, deep - 5], [side * wide * 0.7, y - 3.8, deep + 0.6], [side * end, y - 4 + (i % 2), deep + 2.4]], [1.5, 1.6, 1.3, 0.25], RIB, { sides: 5 })
      }
    }
    for (const [i, [x, y, z]] of ([[-12, 38, 12], [-7, 24, 12], [-2, 21, 11], [4, 22, 12], [9, 27, 11], [13, 39, 12], [-15, 41, 9], [16, 42, 9]] as const).entries()) {
      strand(m, [x, y, z], 7 + (i % 3) * 3, Math.sin(time * 1.7 + i) * 1.2)
    }
    for (const x of [-4.5, 0, 4.5]) m.tube([[x, 22, 0], [x * 1.1, 11 + Math.abs(x) * 0.7, 1]], [4, 0.2], SHAG, { sides: 4 })

    // Lewa łapa opiera się palcami o ziemię, prawa bije.
    const [from, to, t] = swipe < 0.5 ? [BIES_PAW[0], BIES_PAW[1], swipe * 2] : [BIES_PAW[1], BIES_PAW[2], swipe * 2 - 1]
    biesArm(m, -1, [-27, 11 + footLift(-1, dizzy, time), 17], 0, time)
    biesArm(m, 1, add(between(from, to, t), [0, breath * 0.4 + footLift(1, dizzy, time), 0]), Math.min(1, swipe * 2), time)
    // Zwój z zaklęciem przywiązany do ramienia.
    m.along([-25, 41, 12], [-1, 0.4, 0], [0.3, 0, 1], () => HELD.pain(m), 0.8)

    m.within(add(BIES_HEAD, [0, breath * 0.6, 0]), reeling([BIES_BOW - jaw * 0.2, sway * 0.05, dead ? 0.3 : 0], dizzy, time), () => biesHead(m, jaw, dead, time))
  })
}

/** Łapa biesa: kudłaty bark i łokieć, dwie gołe kości przedramienia i wielka, zakrwawiona dłoń. `struck` unosi ją z ziemi. */
function biesArm(m: Model, side: 1 | -1, hand: Vec, struck: number, time: number): void {
  const shoulder: Vec = [side * 16, 47, 5]
  const elbow = jointOf(shoulder, hand, 21, 23, [side, 0.1, -0.4])
  m.ball(shoulder, [8.4, 8, 8], FUR, 7)
  m.tube([shoulder, elbow], [5, 3.4], FUR, { sides: 6 })
  m.ball(elbow, [6, 7, 6], FUR, 7)
  for (const [x, z, long] of [[-4, 2, 9], [0, 4.4, 11], [4, 2, 9], [0, -3.6, 10]] as const) {
    m.tube([add(elbow, [x, 3, z]), add(elbow, [x * 1.4, -1, z * 1.3]), add(elbow, [x * 1.1, -long, z])], [3, 3, 0.2], SHAG, { sides: 4 })
  }
  // Promień i łokieć: między kośćmi widać na wylot.
  for (const x of [-1.9, 1.9]) m.tube([add(elbow, [x * 0.8, 0, 1]), between(add(elbow, [x * 1.3, 0, 1]), add(hand, [x, 0, 0]), 0.5), add(hand, [x * 0.7, 0, 0])], [1.5, 1.1, 1.5], RIB, { sides: 5 })
  m.tube([add(elbow, [1.4, -5, 2]), between(elbow, hand, 0.6), add(hand, [-1, 1, 1])], [0.9, 0.6, 0.5], GORE, { sides: 4 })
  strand(m, add(between(elbow, hand, 0.3), [side, 0, 2]), 6, Math.sin(time * 2 + side) * 0.8, 0.7)
  m.ball(add(hand, [0, 0.8, 0]), [3.4, 3, 3.2], SHAG, 6)
  const down: Vec = [side * 0.1 * (1 - struck), mix(-0.8, -0.35, struck), mix(0.62, 0.9, struck)]
  longHand(m, hand, down, [0, mix(0.62, 0.9, struck), mix(0.8, 0.35, struck)], { size: 1.3, spread: 0.5 + struck * 0.6, curl: mix(0.75, 0.3, struck), skin: FLAYED, tips: GORE })
}

/** Wąski łeb z długim pyskiem pełnym cienkich kłów i porożem łosia. */
function biesHead(m: Model, jaw: number, dead: boolean, time: number): void {
  /** Szczęka jest z przodu węższa, więc zęby schodzą się ku nozdrzom. */
  const teeth = (rows: number, wide: number, narrow: number, from: number, to: number, y: number, long: number) => {
    for (const side of SIDES) {
      for (let i = 0; i < rows; i++) {
        const t = i / (rows - 1)
        const root: Vec = [side * mix(wide, narrow, t), y, mix(from, to, t)]
        m.tube([root, add(root, [side * 0.5, long * (i % 2 ? 0.75 : 1), 0.7])], [0.72, 0.08], FANG, { sides: 4 })
      }
    }
  }
  // Żuchwa wisi szeroko otwarta.
  m.within([0, -3.4, 2], [0.42 + jaw * 0.42, 0, 0], () => {
    m.along([0, 0, 0], [0, 0, 1], [0, 1, 0], () => m.loft([{ y: -2, rx: 4.6, rz: 2, z: -1.4 }, { y: 8, rx: 3.8, rz: 1.6, z: -1.4 }, { y: 16, rx: 2.8, rz: 1.2, z: -1.2 }, { y: 18, rx: 1.2, rz: 0.7, z: -1 }], 7, MUZZLE))
    m.ribbon([[-3, 0.5, 1], [-2.6, 0.3, 8], [-1.6, 0.2, 15]], [[3, 0.5, 1], [2.6, 0.3, 8], [1.6, 0.2, 15]], GORE)
    teeth(6, 3.8, 2, 3, 16.4, 0, 4.2)
    for (const [i, x] of [-2.4, 0.4, 2.6].entries()) strand(m, [x, -2, 12 - i * 3], 6 + i * 2, Math.sin(time * 1.9 + i * 2) * 0.9, 0.7)
  })
  m.loft([{ y: -5.4, rx: 3.6, rz: 5, z: 3.4 }, { y: -1, rx: 4.6, rz: 6, z: 4 }], 6, GORE)
  m.along([0, 0, 0], [0, 0, 1], [0, 1, 0], () => {
    m.loft([
      { y: -7, rx: 5.6, rz: 5.4, z: 1 },
      { y: 0, rx: 6.6, rz: 5.6, z: 1.6 },
      { y: 6, rx: 5.2, rz: 4.2, z: 0.4 },
      { y: 13, rx: 3.8, rz: 3, z: -0.6 },
      { y: 19, rx: 3.4, rz: 2.4, z: -1 },
      { y: 21.4, rx: 1.8, rz: 1.4, z: -1.2 },
    ], 9, MUZZLE)
  })
  teeth(8, 4.4, 1.6, 4, 20.6, -2.2, -4)
  for (const side of SIDES) {
    m.ball([side * 1.6, 0.4, 20.4], [0.9, 0.8, 0.8], PIT, 5)
    // Uszy położone po sobie i kudły na policzkach.
    m.tube([[side * 5.6, 3, -2], [side * 10, 3.4, -4], [side * 13, 1, -5]], [[1.4, 1], [2.2, 1], [0.2, 0.2]], SHAG, { sides: 5 })
    for (const y of [1.4, -2.6]) m.tube([[side * 5.6, y, -1], [side * 8.6, y - 3.4, -1.6], [side * 9, y - 9, -1]], [2.6, 2.2, 0.2], SHAG, { sides: 4 })
    if (dead) m.tube([biesEye(side, 0.4), add(biesEye(side, 0.6), [side * 1.8, 0.8, -1.6])], [0.7], HOLLOW, { sides: 4 })
    else m.ball(biesEye(side, 0), [2.5, 2, 1.7], HOLLOW, 6)
    m.tube([[side * 6.6, 5.4, 2.6], [side * 1.8, 3.6, 8.6]], [[1.5, 1.3], [1, 1]], MUZZLE, { sides: 4 })
    antler(m, side)
  }
  for (const [x, long] of [[-3, 4], [0, 6], [3, 4.6]]) m.tube([[x, 6, -2], [x * 1.1, 7.2, 2.6], [x * 1.2, 7 - long * 0.6, 6.4]], [2.6, 2, 0.2], SHAG, { sides: 4 })
  if (!dead) biesEyes(m)
}

/** Poroże łosia: krótka tyka, szeroka łopata i odnogi zagięte do góry. */
function antler(m: Model, side: number): void {
  const at = (x: number, y: number, z = 0): Vec => [side * x, y, z - 2]
  m.tube([at(3.4, 5), at(8, 9), at(10.6, 15)], [2.6, 2.4, 2.8], ANTLER, { sides: 6 })
  m.tube([at(10, 13), at(13, 21), at(16.4, 28)], [[2.8, 1.6], [5, 1.2], [4.4, 1]], ANTLER, { sides: 6 })
  const tines = [
    [at(6, 7), at(11, 7, 5), at(15.6, 11, 8)],
    [at(9.6, 19), at(4.8, 25), at(5, 33, 1)],
    [at(13, 27), at(10.6, 35), at(12, 43, 1)],
    [at(16.6, 29), at(18, 36), at(22.6, 43, 1)],
    [at(19, 26), at(25, 30), at(31, 36, 1)],
    [at(16.6, 19), at(24, 20), at(30.6, 25, 1)],
  ]
  for (const line of tines) m.tube(line, [2, 1.5, 0.15], ANTLER, { sides: 5 })
}

// ---------- Licho ----------

const HUSK = dye('#d9c79f', '#9c8965', '#51442f')
const SOCKET = dye('#6b5a43', '#3d3127', '#1d1716')
const VEIN = dye('#a98f78', '#6d5148', '#3b2a2a')
const EYEBALL = dye('#ffffff', '#ddd8ce', '#8f8a92')
const IRIS = dye('#c9cdd2', '#8d939c', '#565a66')
const SLIT = glow('#e0322e')

const LICHO_HEAD: Vec = [0, 67, 5]
const LICHO_EYE: Vec = [0, 4.4, 7.6]
/** Prawa dłoń: wisi przed piersią, idzie nad głowę i spada na gracza. */
const LICHO_HAND: readonly [Vec, Vec, Vec] = [[6, 40, 13], [18, 74, 8], [1, 44, 32]]

/** Szarpnięcie: licho stoi napięte i co chwilę coś nim rzuca. `part` rozdziela głowę od reszty ciała. */
function spasm(time: number, part: number): number {
  const beat = Math.floor(time * SKETCH_FPS)
  if (hash2(beat >> 2, 31 + part) < 0.52) return 0
  return (hash2(beat, 41 + part) - 0.5) * 2
}

const lichoEye = (m: Model, look: number): void => {
  m.ball(add(LICHO_EYE, [look * 0.9, 0, 4.5]), [2.5, 2.7, 1.2], IRIS, 7)
  m.ball(add(LICHO_EYE, [look * 1.1, 0, 5.5]), [0.75, 2.2, 0.6], SLIT, 5)
}

/** Licho, co nigdy nie śpi: łysa, żylasta głowa z jednym wybałuszonym okiem i napięte, kościste ciało. */
function buildLicho(m: Model, { jaw, swipe, dead, dizzy, time }: Sculpted): void {
  const tic = dead ? 0 : spasm(time, 0)
  const jerk = dead ? 0 : spasm(time, 1)
  // Drży bez przerwy, nawet między szarpnięciami.
  const shiver = dead ? 0 : (Math.floor(time * SKETCH_FPS) % 2 ? 0.35 : -0.35)
  // Chude nogi o wielkich kolanach.
  for (const side of SIDES) {
    const lift = footLift(side, dizzy, time)
    const hip: Vec = [side * 4, 31, 0]
    const foot: Vec = [side * 7, 3 + lift, side * -1.5]
    const knee = jointOf(hip, foot, 14.8, 14.6, [side * 0.7, 0, 1])
    m.tube([hip, between(hip, knee, 0.5), knee], [2.6, 2, 1.5], HUSK, { sides: 6 })
    m.ball(knee, [2.8, 2.7, 2.7], HUSK, 6)
    m.tube([knee, between(knee, foot, 0.35), foot], [1.7, 2, 1.2], HUSK, { sides: 6 })
    m.tube([[foot[0], 2 + lift, foot[2] - 2], [foot[0] + side, 1.6 + lift, foot[2] + 4]], [[1.9, 1.6], [2.6, 1.2]], HUSK, { sides: 5 })
    for (const x of [-1.8, 0, 1.8]) m.tube([[foot[0] + side + x, 1.2 + lift, foot[2] + 3.6], [foot[0] + side + x * 1.6, 0.9 + lift, foot[2] + 9.6]], [1, 0.4], HUSK, { sides: 4 })
  }
  m.loft([{ y: 27, rx: 2.6, rz: 2.6 }, { y: 30.6, rx: 6, rz: 4 }, { y: 34.6, rx: 6.8, rz: 4 }, { y: 36, rx: 4, rz: 3 }], 8, HUSK)

  m.bent([0, 34, 0], [leanOf(swipe) * 1.1 + 0.1, tic * 0.07, jerk * 0.05 + shiver * 0.01], () => {
    // Zapadnięty brzuch, a nad nim skóra tak napięta, że widać każde żebro.
    m.loft([{ y: 34, rx: 5.2, rz: 3.2 }, { y: 38, rx: 3.7, rz: 2.6, z: -0.8 }, { y: 42, rx: 5, rz: 3.4, z: -0.6 }], 8, HUSK)
    m.loft([{ y: 40, rx: 5.2, rz: 3.4 }, { y: 46, rx: 7.6, rz: 4.8 }, { y: 52, rx: 7.4, rz: 4.4 }, { y: 55, rx: 5, rz: 3 }], 9, SOCKET)
    for (let i = 0; i < 5; i++) {
      const y = 52.6 - i * 2.9
      const wide = [8, 9, 9.2, 8.6, 6.8][i]
      for (const side of SIDES) {
        const around = [2.5, 1.7, 0.95, 0.24].map((a): Vec => [side * Math.sin(a) * wide, y - (1 + Math.cos(a)) * 1.1, Math.cos(a) * wide * 0.68])
        m.tube(around, [0.95, 1.05, 1.05, 0.8], i === 4 ? VEIN : HUSK, { sides: 5 })
      }
    }
    m.tube([[0, 52.6, 5], [0, 42.4, 5.8]], [[1.5, 0.8], [1.1, 0.7]], HUSK, { sides: 5 })
    // Barki uniesione do uszu i ostre obojczyki.
    for (const side of SIDES) {
      m.tube([[side * 1.2, 53, 4.8], [side * 6, 55.4, 4], [side * 11.4, 56 + shiver, 0]], [1.1, 1.2, 1.5], HUSK, { sides: 5 })
      m.tube([[0, 57, -1.6], [side * 6, 57.4, -1.6], [side * 11.4, 56 + shiver, 0]], [2.6, 2.4, 1.8], HUSK, { sides: 6 })
      m.tube([[side * 3.4, 63, 2], [side * 1.4, 53.4, 4.6]], [0.9, 0.7], HUSK, { sides: 4 })
      m.ball([side * 11.4, 55.6 + shiver, 0], [3, 3, 3], HUSK, 6)
    }
    m.tube([[0, 54, -1], [0, 61, 0.8], [0, 66, 2]], [2.8, 2.3, 2.6], HUSK, { sides: 7 })

    // Lewe przedramię przyciśnięte do brzucha, prawa dłoń zwisa przed piersią.
    const [from, to, t] = swipe < 0.5 ? [LICHO_HAND[0], LICHO_HAND[1], swipe * 2] : [LICHO_HAND[1], LICHO_HAND[2], swipe * 2 - 1]
    const left: Vec = [-7 + jerk * 0.6, 43.4 + shiver, 10.4]
    lichoArm(m, -1, left)
    longHand(m, left, [0.2, -1, 0.3], [0, 0.3, 1], { size: 1.16, spread: 0.15 + Math.abs(jerk) * 0.4, curl: 0.5, skin: HUSK })
    const right = add(between(from, to, t), [tic * 0.7, -shiver, 0])
    lichoArm(m, 1, right)
    const reach = Math.min(1, swipe * 2)
    longHand(m, right, [-0.35, mix(-1, -0.3, reach), mix(0.35, 1, reach)], [0, mix(0.35, 1, reach), mix(1, 0.3, reach)], { size: 1.3, spread: 0.3 + reach * 0.9 + Math.abs(tic) * 0.3, curl: mix(0.35, 0.15, reach), skin: HUSK })
    // Zwój z czarem śmierci uwiązany u biodra.
    m.along([-8.6, 33, 3], [-1, 0.25, 0], [-0.2, 0, 1], () => HELD.death(m), 0.72)

    const pose = reeling([0.06 - jaw * 0.1, tic * 0.22, jerk * 0.2 + (dead ? 0.3 : 0)], dizzy, time)
    m.within(add(LICHO_HEAD, [shiver * 0.5, 0, 0]), pose, () => lichoHead(m, jaw, dead, tic, time))
  })
}

function lichoArm(m: Model, side: 1 | -1, hand: Vec): void {
  const shoulder: Vec = [side * 11.4, 55.6, 0]
  const elbow = jointOf(shoulder, hand, 15.5, 14.5, [side, -0.9, -0.3])
  m.tube([shoulder, between(shoulder, elbow, 0.4), elbow], [1.8, 1.9, 1.3], HUSK, { sides: 6 })
  m.ball(elbow, [2.3, 2.3, 2.3], HUSK, 6)
  m.tube([elbow, between(elbow, hand, 0.35), hand], [1.6, 1.9, 1.2], HUSK, { sides: 6 })
}

/** Głowa jak jajo: oko w wieńcu drobnych ślepi, żyły na czaszce i uśmiech bez warg. */
function lichoHead(m: Model, jaw: number, dead: boolean, tic: number, time: number): void {
  // Żuchwa pod uśmiechem.
  m.within([0, -5, 0], [jaw * 0.3, 0, 0], () => {
    m.loft([{ y: -6.4, rx: 2.6, rz: 2.2, z: 3.6 }, { y: -4.4, rx: 4.6, rz: 4.4, z: 2.4 }, { y: -2.8, rx: 5.6, rz: 5.4, z: 1.4 }], 9, HUSK)
    for (let i = 0; i < 8; i++) {
      const x = (i - 3.5) * 1.5
      const root: Vec = [x, -3 + x * x * 0.07, 7 - x * x * 0.11]
      m.tube([root, add(root, [0, 3.2 - (i % 2) * 0.9, 0.4])], [0.8, 0.12], FANG, { sides: 4 })
    }
  })
  m.loft([{ y: -8.6, rx: 4.2, rz: 4.4, z: 1.8 }, { y: -2, rx: 6.2, rz: 6.4, z: 0.6 }], 9, PIT)
  m.loft([
    { y: -2.6, rx: 6.6, rz: 6.6, z: 0.4 },
    { y: 0.6, rx: 7.8, rz: 7.9 },
    { y: 5, rx: 8.6, rz: 8.8, z: -0.4 },
    { y: 11, rx: 8, rz: 8.4, z: -1 },
    { y: 16, rx: 5.6, rz: 6, z: -1.4 },
    { y: 18.4, rx: 2.2, rz: 2.4, z: -1.6 },
  ], 11, HUSK)
  for (let i = 0; i < 7; i++) {
    const x = (i - 3) * 1.6
    const root: Vec = [x, -1.8 + x * x * 0.07, 7.3 - x * x * 0.1]
    m.tube([root, add(root, [0, -3.4 + (i % 2) * 0.9, 0.3])], [0.74, 0.12], FANG, { sides: 4 })
  }
  // Kąciki uśmiechu sięgają uszu.
  for (const side of SIDES) m.tube([[side * 4.8, -2.6, 5.4], [side * 6.6, -0.6, 4], [side * 7.7, 2.6, 1.6]], [0.9, 0.9, 0.2], PIT, { sides: 4 })
  const crown = onFront([{ y: 5, rx: 8.6, rz: 8.8, z: -0.4 }, { y: 11, rx: 8, rz: 8.4, z: -1 }, { y: 16, rx: 5.6, rz: 6, z: -1.4 }], 0.2)
  for (const [x, y, dx, dy] of [[-3, 9.4, -2.4, 3.6], [1, 11, 0.6, 3.6], [4.4, 9, 1.4, 3.4], [-5.8, 7, -0.6, 2.6]] as const) {
    m.tube([crown(x, y), crown(x + dx * 0.4, y + dy * 0.5), crown(x + dx, y + dy)], [0.9, 0.7, 0.2], VEIN, { sides: 4 })
  }

  // Oko wychodzi z oczodołu i nigdy się nie zamyka.
  m.ball(add(LICHO_EYE, [0, 0, -0.4]), [5.4, 5.1, 2.4], SOCKET, 10)
  m.ball(add(LICHO_EYE, [0, 0, 0.8]), [4.2, 4.1, 4.4], EYEBALL, 9)
  for (let i = 0; i < 13; i++) {
    const angle = (i / 13) * Math.PI * 2 + 0.2
    const far = i % 2 ? 5.7 : 6.8
    const x = Math.cos(angle) * far
    // Pod okiem wieniec jest ciaśniejszy, żeby nie zasłaniał zębów.
    const y = Math.sin(angle) * far * (Math.sin(angle) < 0 ? 0.76 : 0.94) + LICHO_EYE[1]
    const size = 0.85 + (i % 3) * 0.28
    const z = 8.4 - x * x * 0.055 - Math.max(0, y - 6) * 0.1
    m.ball([x, y, z], [size, size, size], EYEBALL, 5)
    m.ball([x, y, z + size * 0.8], [size * 0.42, size * 0.42, size * 0.4], PIT, 4)
  }
  if (dead) m.ball(add(LICHO_EYE, [0, 0, 4.6]), [2.4, 2.4, 1], SOCKET, 7)
  else lichoEye(m, tic * 0.7 + Math.sin(time * 1.3) * 0.5)
}

// ---------- Wąpierz ----------

const HIDEOUS = dye('#b9a28c', '#7a675b', '#3b3034')
const WITHERED = dye('#96806f', '#5c4b45', '#2c2328')
const MEMBRANE = dye('#a98c74', '#66504a', '#30242a')
const WHITE_EYES: Glare = [glow('#c9d6e6'), glow('#ffffff')]
/** Czerwona energia, od najciemniejszej do najjaśniejszej. */
const ENERGY = ['#8c1420', '#d92b2b', '#ff5a45', '#ffc0a0'].map(glow)

const WAPIERZ_HEAD: Vec = [0, 64, 7]
const WAPIERZ_HAND: readonly [Vec, Vec, Vec] = [[21, 41, 12], [22, 74, 6], [1, 46, 34]]

/** Oczy głęboko pod łukami brwi. */
function wapierzEyes(m: Model): void {
  for (const side of SIDES) {
    m.ball([side * 2.7, 0.6, 6], [1.35, 1, 0.9], WHITE_EYES[0], 6)
    m.ball([side * 2.6, 0.6, 6.7], [0.7, 0.6, 0.5], WHITE_EYES[1], 5)
  }
}

/** Otwarta rana, którą płynie czerwona energia: jasny odcinek wędruje od początku do końca. */
function vein(m: Model, line: readonly Vec[], time: number, luck: number, thick = 0.7): void {
  for (let i = 0; i < line.length - 1; i++) {
    const wave = Math.sin(time * 6 - i * 1.5 + luck * 7)
    const heat = Math.max(0, Math.min(3, Math.round(1.3 + wave * 1.7)))
    m.tube([line[i], line[i + 1]], [thick * (0.8 + heat * 0.16)], time === 0 ? GORE : ENERGY[heat], { sides: 4 })
  }
}

/** Wąpierz: nagi, wyschnięty trup z postrzępionymi skrzydłami. Wisi w powietrzu, kapie z niego krew, a w ranach płynie energia. */
function buildWapierz(m: Model, { jaw, swipe, dead, dizzy, time }: Sculpted): void {
  const beat = Math.sin(time * 4.2)
  const hang = Math.sin(time * 2.1)
  const drift = dead ? 0 : 1
  m.bent([0, 40, 0], [leanOf(swipe) * 1.1 + 0.08, 0, hang * 0.03], () => {
    wing(m, 1, dead ? -0.5 : beat * 0.2, 0)
    wing(m, -1, dead ? -0.5 : beat * 0.2, 1)

    // Nogi zwisają bezwładnie: lewa zgięta, prawa wyciągnięta ku ziemi.
    for (const side of SIDES) {
      const bend = side < 0 ? 1 : 0
      const hip: Vec = [side * 4, 33, 0]
      const knee: Vec = [side * (5.6 + bend * 3.4), 20 + bend * 3, 5 + bend * 5 + hang * drift]
      const ankle: Vec = [side * (5 + bend * 2), 5 + bend * 5 + footLift(side, dizzy, time), -2 - bend * 3 + hang * 2 * drift]
      m.tube([hip, between(hip, knee, 0.45), knee], [3.4, 3.1, 2], HIDEOUS, { sides: 7 })
      m.ball(knee, [2.5, 2.4, 2.4], HIDEOUS, 6)
      m.tube([knee, between(knee, ankle, 0.35), ankle], [2, 2.4, 1.1], HIDEOUS, { sides: 6 })
      m.tube([ankle, add(ankle, [side * 0.6, -3.2, 2.4]), add(ankle, [side, -6, 5])], [[1.4, 1.4], [2, 1.2], [2.2, 0.7]], HIDEOUS, { sides: 5 })
      for (const x of [-1.6, 0, 1.6]) m.tube([add(ankle, [side + x, -5.6, 4.6]), add(ankle, [side + x * 1.4, -8, 6])], [0.8, 0.2], WITHERED, { sides: 4 })
      vein(m, [add(hip, [side * 1.4, -2, 3]), add(between(hip, knee, 0.5), [side, 0, 3]), add(knee, [0, 1, 2.6]), add(between(knee, ankle, 0.4), [side * 0.4, 0, 2.4])], time, side)
      drip(m, add(ankle, [side, -8, 6]), -6, time, side * 0.2 + 0.3)
    }

    // Zapadnięty brzuch, wystające żebra i fałdy wyschniętej skóry.
    m.loft([
      { y: 30, rx: 3.4, rz: 3 },
      { y: 34, rx: 6.4, rz: 4.2 },
      { y: 40, rx: 4.9, rz: 3.4, z: 0.4 },
      { y: 46, rx: 7.6, rz: 5, z: 1 },
      { y: 52, rx: 9.4, rz: 5.4, z: 1 },
      { y: 56.4, rx: 7.6, rz: 4.4, z: 1 },
      { y: 59, rx: 3.6, rz: 3.2, z: 1.6 },
    ], 10, HIDEOUS)
    for (let i = 0; i < 4; i++) {
      const y = 50.6 - i * 2.7
      const wide = [9.3, 8.9, 8.2, 7.2][i]
      for (const side of SIDES) m.tube([1.5, 0.95, 0.42].map((a): Vec => [side * Math.sin(a) * wide, y + Math.sin(a) * 1.4 - 1.4, 1 + Math.cos(a) * wide * 0.62]), [0.7, 0.8, 0.3], i % 2 ? WITHERED : HIDEOUS, { sides: 4 })
    }
    for (const side of SIDES) m.tube([[side * 1, 55, 5.4], [side * 10.4, 56.6, 2]], [1, 1.5], HIDEOUS, { sides: 5 })
    // Wyrwane kawałki ciała: w głębi mięso, po brzegach strzępy.
    for (const [x, y, z, wide, tall] of [[-5, 49, 5.8, 2.6, 3.4], [3.6, 42, 4.4, 2.3, 2.8], [6.4, 53.4, 4.6, 1.9, 2.3], [-2.4, 36, 4.2, 1.8, 2.2]] as const) {
      m.ball([x, y, z], [wide, tall, 0.9], GORE, 6)
      for (const turn of [0.4, 1.7, 2.9, 4.4, 5.4]) {
        const rim: Vec = [x + Math.cos(turn) * wide, y + Math.sin(turn) * tall, z + 0.2]
        m.tube([rim, add(rim, [Math.cos(turn) * 0.4, Math.sin(turn) * 0.5 - 0.8, 1.5])], [0.9, 0.1], WITHERED, { sides: 4 })
      }
      strand(m, [x, y - tall, z + 0.4], 5, hang * 0.4, 0.55)
      drip(m, [x, y - tall - 4, z + 0.6], -4, time, Math.abs(x) * 0.17)
    }
    vein(m, [[-8, 55, 4], [-6, 52, 6], [-5, 49, 7], [-2, 46, 6.4], [0, 43, 5.4], [3.6, 42, 5.6], [2.4, 38, 4.6], [-2.4, 36, 5]], time, 0.3, 0.8)
    vein(m, [[8.6, 56, 4], [6.4, 53.4, 6], [3, 50, 6.8], [1.4, 46.4, 6.4], [3.6, 42, 5.6]], time, 1.1, 0.8)

    const [from, to, t] = swipe < 0.5 ? [WAPIERZ_HAND[0], WAPIERZ_HAND[1], swipe * 2] : [WAPIERZ_HAND[1], WAPIERZ_HAND[2], swipe * 2 - 1]
    wapierzArm(m, -1, [-20, 38 + hang * drift, 9], 0, time)
    wapierzArm(m, 1, add(between(from, to, t), [0, -hang * drift, 0]), Math.min(1, swipe * 2), time)
    // Zwój ozdrowienia uwiązany w pasie.
    m.along([7, 32, 3.6], [1, 0.3, 0], [0.3, 0, 1], () => HELD.healing(m), 0.72)

    m.tube([[0, 57, 1], [0, 62, 4]], [2.8, 2.6], HIDEOUS, { sides: 7 })
    m.within(WAPIERZ_HEAD, reeling([0.08 - jaw * 0.14, hang * 0.08, dead ? 0.35 : -0.08], dizzy, time), () => wapierzHead(m, jaw, dead, hang, time))
  })
}

function wapierzArm(m: Model, side: 1 | -1, hand: Vec, reach: number, time: number): void {
  const shoulder: Vec = [side * 10.4, 55, 1]
  const elbow = jointOf(shoulder, hand, 15.5, 15.5, [side, -0.4, -0.5])
  m.ball(shoulder, [3.3, 3.3, 3.2], HIDEOUS, 6)
  m.tube([shoulder, between(shoulder, elbow, 0.45), elbow], [2.6, 2.3, 1.5], HIDEOUS, { sides: 6 })
  m.ball(elbow, [1.9, 1.9, 1.9], HIDEOUS, 5)
  m.tube([elbow, between(elbow, hand, 0.35), hand], [1.6, 1.9, 1.1], HIDEOUS, { sides: 6 })
  vein(m, [add(shoulder, [0, 0, 3]), add(between(shoulder, elbow, 0.5), [0, 0, 2.4]), add(elbow, [0, 0, 2]), add(between(elbow, hand, 0.4), [0, 0.4, 1.9]), add(hand, [0, 0.4, 1.2])], time, side * 2)
  const down: Vec = reach > 0 ? [0, mix(-1, -0.2, reach), mix(0.4, 1, reach)] : [side * 0.5, -1, 0.35]
  longHand(m, hand, down, [0, mix(0.35, 1, reach), mix(1, 0.3, reach)], { size: 1.12, spread: 0.6 + reach * 0.6, curl: 0.3, skin: HIDEOUS, tips: WITHERED })
  drip(m, add(hand, [side * 2, -13, 4]), -4, time, side * 0.31 + 0.5)
}

/** Skrzydło nietoperza na trzech długich palcach. Błona jest w strzępach, a lewe (`torn`) ledwie się trzyma. */
function wing(m: Model, side: 1 | -1, flap: number, torn: number): void {
  const turned = (x: number, y: number, z: number): Vec => {
    // Machnięcie obraca całe skrzydło wokół barku.
    const [c, s] = [Math.cos(flap), Math.sin(flap)]
    return [side * (5 + x * c - y * s), 54 + x * s + y * c, z]
  }
  const elbow = turned(11, 13, -8)
  const wrist = turned(17, 27, -8)
  const tips = [turned(33, 37, -10), turned(43, 20, -12), turned(38, 2, -12), turned(20, -13, -10)]
  const root = turned(1, -10, -4)
  m.tube([turned(0, 0, -3), elbow, wrist], [2, 1.7, 1.4], WITHERED, { sides: 6 })
  m.ball(elbow, [2.1, 2.1, 2.1], WITHERED, 5)
  m.tube([wrist, add(wrist, [side * -1, 5, 3])], [1, 0.1], NAIL, { sides: 4 })
  for (const tip of tips.slice(0, 3)) m.tube([wrist, add(between(wrist, tip, 0.5), [0, 1.6, 0.6]), tip], [1.2, 0.8, 0.3], WITHERED, { sides: 4 })
  /** Błona między dwoma palcami: postrzępiony brzeg i prześwity. */
  const web = (hub: Vec, a: Vec, b: Vec, seed: number) => {
    const cuts = 6
    const edge = Array.from({ length: cuts + 1 }, (_, i): Vec => {
      const t = i / cuts
      const bite = i === 0 || i === cuts ? 0 : 0.14 + arc(t) * 0.12 + hash2(i, seed) * (0.2 + torn * 0.28)
      return between(between(a, b, t), hub, bite)
    })
    for (let i = 0; i < cuts; i++) if (hash2(i, seed + 7) > torn * 0.3) m.patch([hub, edge[i], edge[i + 1]], MEMBRANE)
  }
  web(wrist, tips[0], tips[1], 51 + torn)
  web(wrist, tips[1], tips[2], 53 + torn)
  web(wrist, tips[2], tips[3], 55 + torn)
  web(elbow, tips[3], root, 57 + torn)
  m.patch([wrist, tips[3], elbow], MEMBRANE)
  m.patch([elbow, root, turned(0, 0, -3)], MEMBRANE)
}

/** Łysa, pomarszczona głowa o uszach nietoperza; po bokach zwisają strąki włosów i skóry. */
function wapierzHead(m: Model, jaw: number, dead: boolean, hang: number, time: number): void {
  m.within([0, -3.4, 0], [0.12 + jaw * 0.5, 0, 0], () => {
    m.loft([{ y: -5.4, rx: 1.7, rz: 1.8, z: 4 }, { y: -3, rx: 3.4, rz: 3.4, z: 3 }, { y: -0.4, rx: 4, rz: 4, z: 1.8 }], 8, HIDEOUS)
    for (const x of [-2.3, -1, 1, 2.3]) m.tube([[x, -0.8, 5.8 - x * x * 0.14], [x, 0.9, 6 - x * x * 0.14]], [0.55, 0.1], FANG, { sides: 4 })
  })
  m.loft([{ y: -6, rx: 2.8, rz: 3, z: 2 }, { y: -1, rx: 4, rz: 4.4, z: 1.4 }], 7, PIT)
  m.loft([
    { y: -4, rx: 3.6, rz: 3.6, z: 2 },
    { y: -1.4, rx: 5.2, rz: 5.2, z: 0.9 },
    { y: 1.6, rx: 6, rz: 6, z: 0 },
    { y: 5.6, rx: 6.1, rz: 6.4, z: -0.6 },
    { y: 8.6, rx: 4.4, rz: 4.8, z: -1 },
    { y: 10, rx: 1.8, rz: 2, z: -1.2 },
  ], 10, HIDEOUS)
  for (const side of SIDES) {
    m.ball([side * 2.7, 0.6, 5], [2.1, 1.8, 1.2], PIT, 6)
    m.tube([[side * 0.7, 2, 6.4], [side * 3, 3.2, 6], [side * 5.4, 1.8, 3.6]], [0.9, 1.1, 0.6], HIDEOUS, { sides: 4 })
    m.tube([[side * 1.6, -2.2, 5.8], [side * 3.8, -1.6, 4.8], [side * 5.6, 0.2, 2]], [0.6, 1, 0.6], HIDEOUS, { sides: 4 })
    // Wysokie, spiczaste i naderwane uszy.
    m.tube([[side * 5.4, 0, -0.6], [side * 7.8, 4.6, -1], [side * 9.4, 13.4, -1.6]], [[1.4, 0.9], [2.4, 0.8], [0.15, 0.15]], HIDEOUS, { sides: 5 })
    m.tube([[side * 6, 1.2, 0.4], [side * 7.7, 5, 0], [side * 8.9, 10.4, -0.8]], [[0.6, 0.5], [1.2, 0.5], [0.1, 0.1]], GORE, { sides: 4 })
    m.tube([[side * 2.1, -3.6, 5.4], [side * 2.1, -7, 6]], [0.7, 0.1], FANG, { sides: 4 })
    for (const [i, [x, y, z, long]] of ([[5.4, -0.6, 0, 13], [4.6, 1, -3, 17], [5.6, -1.6, 2, 9]] as const).entries()) {
      m.tube([[side * x, y, z], [side * (x + 1.4), y - long * 0.5, z + 1], [side * (x + 0.6 + hang * 0.6), y - long, z + 1.6]], [1.2, 0.9, 0.1], i === 1 ? WITHERED : SHAG, { sides: 4 })
    }
  }
  // Zmarszczki na czole i zapadnięty nos.
  for (const y of [4.6, 6.4]) m.tube([[-3.4, y - 0.5, 5.2], [0, y, 6.2], [3.4, y - 0.5, 5.2]], [0.3, 0.55, 0.3], WITHERED, { sides: 4 })
  m.patch([[-0.9, -1.8, 6.4], [0.9, -1.8, 6.4], [0, 0.5, 6.6]], PIT)
  vein(m, [[4.4, 7, 3.6], [3.6, 4.4, 5.4], [4.6, 1.8, 5], [3.8, -1.2, 5.2]], time, 2.2, 0.5)
  drip(m, [1.6, -7, 6], -40, time, 0.65)
  if (!dead) wapierzEyes(m)
}

/** Oczy szkieletu w ciemności, na wysokości jego głowy. */
const lurking = (head: Vec, eyes: Glare) => (m: Model) => m.within(head, [0, 0, 0], () => skullEyes(m, eyes))

export const MONSTERS: Record<MonsterKind, MonsterModel> = {
  rat: { unit: 0.005, middle: 0.12, crown: 60, flesh: true, build: buildRat, eyes: (m) => m.within(RAT_HEAD, [0.2, 0, 0], () => ratEyes(m)) },
  keeper: { unit: 0.0054, middle: 0.2, crown: 80, build: buildKeeper, eyes: lurking(KEEPER_HEAD, GOLD_EYES) },
  swordsman: { unit: 0.0054, middle: 0.2, crown: 79, build: buildSwordsman, eyes: lurking(SWORDSMAN_HEAD, COLD_EYES) },
  axeman: { unit: 0.0057, middle: 0.22, crown: 82, build: buildAxeman, eyes: lurking(AXEMAN_HEAD, RED_EYES) },
  utopiec: { unit: 0.0055, middle: 0.2, crown: 76, flesh: true, build: buildUtopiec, eyes: utopiecLurks },
  bies: { unit: 0.0052, middle: 0.17, crown: 84, flesh: true, build: buildBies, eyes: (m) => m.within(BIES_HEAD, [BIES_BOW, 0, 0], () => biesEyes(m)) },
  licho: { unit: 0.0053, middle: 0.24, crown: 91, flesh: true, build: buildLicho, eyes: (m) => m.within(LICHO_HEAD, [0, 0, 0], () => lichoEye(m, 0)) },
  wapierz: { unit: 0.0053, middle: 0.27, crown: 84, flesh: true, build: buildWapierz, eyes: (m) => m.within(WAPIERZ_HEAD, [0, 0, 0], () => wapierzEyes(m)) },
  zeber: { unit: 0.0053, middle: 0.27, crown: 92, flesh: true, build: buildZeber, eyes: zeberLurks },
}

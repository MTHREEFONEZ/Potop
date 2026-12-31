import type { MonsterKind } from '../game/types.ts'
import { battleAxe, broadsword, dagger, HELD, keyRing } from './armory.ts'
import { add, between, dye, flat, FRINGE, glow, jointOf, Model, onFront, SKETCH_FPS, type Dye, type Lens, type Placement, type RenderOptions, type Ring, type Vec } from './model.ts'
import type { Surface } from './spray.ts'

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
}

interface MonsterModel {
  /** Bok jednostki modelu w płytkach lochu. */
  unit: number
  /** Wysokość środka ciała w płytkach – stąd lecą odłamki. */
  middle: number
  /** Wysokość czubka głowy w jednostkach modelu: nad nim krążą gwiazdki ogłuszonego. */
  crown: number
  /** Z krwi i kości: po ciosie tryska krew, a nie odłamki. */
  flesh?: boolean
  build: (m: Model, pose: Required<MonsterPose>) => void
  /** Same oczy, gdy potwór czai się w ciemności. */
  eyes: (m: Model) => void
}

const model = new Model()

export function drawMonster(target: Surface, lens: Lens, placement: Omit<Placement, 'unit'> & { size?: number }, kind: MonsterKind, pose: MonsterPose, options: RenderOptions = {}, eyesOnly = false): void {
  const { unit, build, eyes } = MONSTERS[kind]
  const { swipe = 0, dead = false, jaw, dizzy = 0 } = pose
  const place = { ...placement, unit: unit * (placement.size ?? 1) }
  const depth = Math.max(0.05, (place.x - lens.x) * lens.fx + (place.y - lens.y) * lens.fy)
  model.begin(dead ? 0 : pose.time, (lens.focal / depth) * place.unit)
  // Oddech i kołysanie przeskakują z klatki na klatkę, jak w filmie rysunkowym.
  if (eyesOnly) eyes(model)
  else build(model, { jaw, swipe, dead, dizzy: dead ? 0 : dizzy, time: dead ? 0 : Math.floor(pose.time * SKETCH_FPS) / SKETCH_FPS })
  model.paint(target, lens, place, { fringe: eyesOnly ? undefined : FRINGE, ...options })
}

// ---------- Wspólne kawałki ----------

const SIDES = [-1, 1] as const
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

const mix = (a: number, b: number, t: number): number => a + (b - a) * t
/** Łuk od 0 przez 1 z powrotem do 0. */
const arc = (t: number): number => Math.sin(Math.max(0, Math.min(1, t)) * Math.PI)

/** Chwyt broni: gdzie jest dłoń i dokąd biegnie ostrze. */
type Grip = readonly [hand: Vec, up: Vec]
/** Droga dłoni z bronią: spoczynek, zamach nad głowę i cios w gracza. */
function gripAt(swipe: number, [rest, high, low]: readonly [Grip, Grip, Grip]): Grip {
  const [from, to, t] = swipe < 0.5 ? [rest, high, swipe * 2] : [high, low, swipe * 2 - 1]
  return [between(from[0], to[0], t), between(from[1], to[1], t)]
}
/** Rytm skakania ogłuszonego potwora: od −1 (stoi na lewej nodze) do 1 (na prawej). */
export const hopAt = (time: number): number => Math.sin(time * 6.4)
/** O ile jednostek ogłuszony podnosi stopę po stronie `side`. */
const footLift = (side: number, dizzy: number, time: number): number => Math.max(0, -side * hopAt(time)) * dizzy * 5
/** Głowa ogłuszonego zatacza kółka; `rest` to jej zwykłe ustawienie. */
const reeling = ([pitch, yaw, roll]: Vec, dizzy: number, time: number): Vec => [pitch + Math.sin(time * 5) * 0.2 * dizzy, yaw, roll + Math.cos(time * 5) * 0.34 * dizzy]
/** Pochylenie tułowia: przy zamachu do tyłu, przy ciosie do przodu. */
const leanOf = (swipe: number): number => (swipe < 0.5 ? -0.24 * swipe : mix(-0.12, 0.34, swipe * 2 - 1))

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
function buildKeeper(m: Model, { jaw, swipe, dead, dizzy, time }: Required<MonsterPose>): void {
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
function buildSwordsman(m: Model, { jaw, swipe, dead, dizzy, time }: Required<MonsterPose>): void {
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
function buildAxeman(m: Model, { jaw, swipe, dead, dizzy, time }: Required<MonsterPose>): void {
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
function buildRat(m: Model, { jaw, swipe, dead, dizzy, time }: Required<MonsterPose>): void {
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

// ---------- Młody bies ----------

const FUR = dye('#7d5a48', '#4b3230', '#251a20')
const SHAG = dye('#5c4238', '#33232a', '#191218')
const SKIN = dye('#b5654c', '#7c3b35', '#43202a')
const SNOUT = dye('#d39a86', '#96594f', '#542f35')
const HOOF = dye('#6d6270', '#3a333f', '#1d1922')

const BIES_HEAD: Vec = [0, 41, 19]
/** O tyle bies pochyla łeb, jak byk przed szarżą. */
const BIES_BOW = 0.3
/** Prawa łapa: wisi tuż nad ziemią, idzie nad łeb i spada na gracza. */
const BIES_PAW: readonly [Vec, Vec, Vec] = [[21, 11, 19], [21, 60, 12], [-2, 27, 36]]
/** Grzbiet od zadu do karku: bies jest zgarbiony i pochylony do przodu. */
const BIES_SPINE: readonly Vec[] = [[0, 21, -16], [0, 33, -14], [0, 45, -7], [0, 46, 3], [0, 41, 12]]
const BIES_GIRTH = [8, 12.6, 16.4, 15, 8.8] as const
const biesEye = (side: number, out: number): Vec => [side * (6.2 + out * 0.5), 3.4 + out * 0.2, 6.6 + out]

function biesEyes(m: Model): void {
  for (const side of SIDES) {
    m.ball(biesEye(side, 0.6), [2.2, 1.7, 1.6], RED_EYES[0], 6)
    m.ball(biesEye(side, 1.8), [1.1, 1, 0.9], RED_EYES[1], 5)
  }
}

/** Młody bies: byczy łeb, rogi i kudłaty garb. Na wpół stoi, a na wpół chodzi na czworaka. */
function buildBies(m: Model, { jaw, swipe, dead, dizzy, time }: Required<MonsterPose>): void {
  const breath = Math.sin(time * 3.4) * 0.7
  const whip = Math.sin(time * 2.6)
  // Cienki ogon z kitą.
  m.tube([[0, 22, -22], [9, 21, -27], [19, 26 + whip, -27], [25 + whip * 2, 35, -26]], [1.7, 1.4, 1.2, 1], SKIN, { sides: 5 })
  m.tube([[25 + whip * 2, 34, -26], [27 + whip * 3, 40, -26], [26 + whip * 4, 46, -26]], [1.4, 3, 0.2], SHAG, { sides: 5 })
  // Zgięte tylne nogi z kopytami.
  for (const side of SIDES) {
    const lift = footLift(side, dizzy, time)
    const hip: Vec = [side * 8, 21, -13]
    const hock: Vec = [side * 14, 4 + lift, -7]
    const knee = jointOf(hip, hock, 12, 11.6, [side * 0.7, 0, 1])
    m.merged(() => {
      m.ball(hip, [7, 8, 8], FUR, 7)
      m.tube([hip, knee], [7, 5.4], FUR, { sides: 7 })
      m.tube([knee, hock], [5.2, 3], FUR, { sides: 6 })
    })
    m.tube([add(hock, [0, 3, 0]), add(hock, [side, -1.6, 1])], [4.6, 3.6], SHAG, { sides: 6 })
    m.loft([{ y: lift, rx: 4.4, rz: 5.2, x: side * 14.6, z: -5 }, { y: 4 + lift, rx: 3.2, rz: 3.6, x: side * 14.4, z: -6 }], 6, HOOF)
  }

  m.bent([0, 18, -12], [leanOf(swipe) * 0.9, 0, whip * 0.012], () => {
    m.tube(BIES_SPINE, BIES_GIRTH.map((girth) => girth + breath * 0.6), FUR, { sides: 9 })
    // Goła, szeroka pierś pod kudłami.
    m.loft([{ y: 20, rx: 8, rz: 6, z: -2 }, { y: 29, rx: 11.6, rz: 8, z: 3 + breath * 0.5 }, { y: 37, rx: 11, rz: 7, z: 8 }], 8, SKIN)
    // Kudły sterczą rzędami od zadu po kark, a na bokach opadają.
    for (const [row, [, y, z]] of BIES_SPINE.entries()) {
      const girth = BIES_GIRTH[row]
      for (const turn of [-1.5, -1, -0.5, 0, 0.5, 1, 1.5]) {
        const out = (far: number, down: number): Vec => [Math.sin(turn) * girth * far, y + Math.cos(turn) * girth * far * 0.96 - down, z - far * 3]
        const long = 1.6 + ((row * 3 + Math.round(turn * 2) + 9) % 3) * 0.16
        m.tube([out(0.84, 0), out(1.16, 0.4), out(long, 3 + Math.abs(turn) * 3)], [4.8, 3.8, 0.3], (row + Math.round(turn * 2)) % 2 ? SHAG : FUR, { sides: 4 })
      }
    }

    // Lewa łapa opiera się knykciami o ziemię, prawa bije.
    const [from, to, t] = swipe < 0.5 ? [BIES_PAW[0], BIES_PAW[1], swipe * 2] : [BIES_PAW[1], BIES_PAW[2], swipe * 2 - 1]
    biesArm(m, -1, [-21, 4.6 + footLift(-1, dizzy, time), 19], 0)
    biesArm(m, 1, add(between(from, to, t), [0, breath + footLift(1, dizzy, time), 0]), arc(swipe) + swipe)
    // Zwój z zaklęciem przywiązany do ramienia.
    m.within([-20.6, 31, 9.6], [0, 0.3, 1.2], () => HELD.pain(m))

    m.within(add(BIES_HEAD, [0, breath * 0.6, 0]), reeling([BIES_BOW - jaw * 0.18, whip * 0.05, dead ? 0.3 : 0], dizzy, time), () => biesHead(m, jaw, dead, breath))
  })
}

/** Gruba łapa z pazurami; `open` rozcapierza palce. */
function biesArm(m: Model, side: 1 | -1, hand: Vec, open: number): void {
  const shoulder: Vec = [side * 14, 38, 5]
  const elbow = jointOf(shoulder, hand, 18, 17, [side, 0, -0.5])
  m.merged(() => {
    m.ball(shoulder, [8, 8, 8], FUR, 7)
    m.tube([shoulder, elbow], [7, 4.8], FUR, { sides: 7 })
  })
  m.tube([elbow, between(elbow, hand, 0.45), hand], [4.6, 5.4, 3.8], SKIN, { sides: 7 })
  // Kudły na łokciu.
  for (const x of [-2.4, 2.4]) m.tube([add(elbow, [x, 2, 1]), add(elbow, [x * 1.6 + side * 2, -6, -3])], [3.2, 0.2], SHAG, { sides: 4 })
  m.ball(hand, [5, 4.4, 4.8], SKIN, 7)
  for (const x of [-3.6, -1.2, 1.2, 3.6]) {
    const knuckle = add(hand, [x * (1 + open * 0.3), 0.6 + open * 2, 4.2])
    const tip = add(knuckle, [x * 0.2, -2.6 + open * 2, 2.6 + open * 1.4])
    m.tube([add(hand, [x * 0.8, 0.6, 1]), knuckle, tip], [1.8, 1.7, 1.3], SKIN, { sides: 5 })
    m.tube([tip, add(tip, [0, -1.8, 2.2])], [1.1, 0.2], HORN, { sides: 4 })
  }
}

/** Byczy łeb: szerokie czoło, długi pysk z kółkiem w nozdrzach i rogi. */
function biesHead(m: Model, jaw: number, dead: boolean, breath: number): void {
  // Żuchwa z krzywymi kłami.
  m.within([0, -5, 3], [0.06 + jaw * 0.5, 0, 0], () => {
    m.along([0, 0, 0], [0, 0, 1], [0, 1, 0], () => m.loft([{ y: -2, rx: 6, rz: 2.8, z: -1.6 }, { y: 8, rx: 4.8, rz: 2.2, z: -1.8 }, { y: 14, rx: 3.6, rz: 1.6, z: -1.6 }], 7, FUR))
    m.ribbon([[-3.6, 0.7, 1], [-3, 0.6, 9], [-1.6, 0.5, 13]], [[3.6, 0.7, 1], [3, 0.6, 9], [1.6, 0.5, 13]], TONGUE)
    for (const side of SIDES) m.tube([[side * 3.6, 0, 11], [side * 4.6, 5, 12]], [1.2, 0.2], TOOTH, { sides: 4 })
  })
  m.loft([{ y: -7, rx: 4.6, rz: 6, z: 7 }, { y: -2, rx: 5.6, rz: 7, z: 7 }], 6, HOLLOW)
  m.along([0, 0, 0], [0, 0, 1], [0, 1, 0], () => {
    m.loft([
      { y: -7, rx: 7, rz: 6.6, z: 1 },
      { y: 0, rx: 9.4, rz: 8, z: 1.4 },
      { y: 6, rx: 8, rz: 6.6, z: 0 },
      { y: 12, rx: 5.6, rz: 4.8, z: -1.6 },
    ], 9, FUR)
    m.loft([{ y: 11, rx: 5.6, rz: 4.7, z: -1.7 }, { y: 16, rx: 6.8, rz: 4.8, z: -2.4 }, { y: 19, rx: 5, rz: 3.4, z: -2.6 }], 8, SNOUT)
  })
  for (const side of SIDES) {
    // Nozdrza rozszerzają się z oddechem.
    m.ball([side * 3, -1.6, 18.4], [1.5 + breath * 0.3, 1.5, 1], PIT, 6)
    // Uszy odstają pod rogami.
    m.tube([[side * 8, 3.4, -1], [side * 13.6, 2, -1], [side * 18, -1.4, 0]], [[1.6, 1.2], [3, 1.2], [0.3, 0.3]], SHAG, { sides: 5 })
    m.ball([side * 8, 7, -1], [3.2, 3, 3.2], SHAG, 6)
    m.tube([[side * 8, 7, -1], [side * 14.4, 9, 0.6], [side * 18.6, 14.6, 3.4], [side * 17.4, 22, 6.6]], [3, 2.7, 1.9, 0.2], HORN, { sides: 6 })
    if (dead) m.tube([biesEye(side, 0.4), add(biesEye(side, 0.6), [side * 2.2, 0.8, -1.6])], [0.8], HOLLOW, { sides: 4 })
    else m.ball(biesEye(side, 0), [2.9, 2.3, 1.9], HOLLOW, 6)
    m.tube([[side * 9.4, 7.4, 3], [side * 2.4, 4.6, 9.6]], [[1.9, 1.6], [1.4, 1.3]], SHAG, { sides: 4 })
  }
  // Żelazne kółko w nosie i zmierzwiona grzywka między rogami.
  m.tube([[-1.8, -3.4, 18.6], [-2.4, -6, 19.6], [0, -7.8, 20], [2.4, -6, 19.6], [1.8, -3.4, 18.6]], [0.7], GOLD, { sides: 4 })
  for (const [x, long] of [[-4, 4], [-1.4, 6], [1.6, 5], [4.2, 3.6]]) m.tube([[x, 9, 0], [x * 1.1, 9.6, 5], [x * 1.2, 9.4 - long, 8.4]], [2.8, 2.2, 0.2], SHAG, { sides: 4 })
  if (!dead) biesEyes(m)
}

/** Oczy szkieletu w ciemności, na wysokości jego głowy. */
const lurking = (head: Vec, eyes: Glare) => (m: Model) => m.within(head, [0, 0, 0], () => skullEyes(m, eyes))

export const MONSTERS: Record<MonsterKind, MonsterModel> = {
  rat: { unit: 0.005, middle: 0.12, crown: 60, flesh: true, build: buildRat, eyes: (m) => m.within(RAT_HEAD, [0.2, 0, 0], () => ratEyes(m)) },
  keeper: { unit: 0.0054, middle: 0.2, crown: 80, build: buildKeeper, eyes: lurking(KEEPER_HEAD, GOLD_EYES) },
  swordsman: { unit: 0.0054, middle: 0.2, crown: 79, build: buildSwordsman, eyes: lurking(SWORDSMAN_HEAD, COLD_EYES) },
  axeman: { unit: 0.0057, middle: 0.22, crown: 82, build: buildAxeman, eyes: lurking(AXEMAN_HEAD, RED_EYES) },
  bies: { unit: 0.0056, middle: 0.17, crown: 72, flesh: true, build: buildBies, eyes: (m) => m.within(BIES_HEAD, [BIES_BOW, 0, 0], () => biesEyes(m)) },
}

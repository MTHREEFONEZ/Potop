import { arc, footLift, leanOf, mix, reeling, SIDES } from './anatomy.ts'
import { add, between, dye, flat, glow, jointOf, Model, SKETCH_FPS, type Dye, type Lens, type RenderOptions, type Vec } from './model.ts'
import type { Sculpted } from './monsters.ts'
import { hash2, type Surface } from './spray.ts'

// Zeber, boss lochu: blade cielsko o sześciu kończynach, głowa wrony i skrzydła, którymi zamyka wyjścia.
// Są tu też jego skok w twarz gracza, głowa zza muru, wrony, zasłony z piór w przejściach i skarb, który po nim zostaje.

const HIDE = dye('#f4efe2', '#bdb5ac', '#6c6570')
const HOLLOWS = dye('#cfc4ba', '#8d8488', '#4c4656')
const PLUME = dye('#4b5f7c', '#2a3449', '#131723')
const QUILL = dye('#2e394d', '#1b2130', '#0c0e17')
const DOWN = dye('#d8d2cb', '#77747e', '#34343f')
const BEAK = dye('#d3cfc0', '#85827c', '#3f3c42')
const GAPE = dye('#f0949a', '#b04a5e', '#5c2136')
const TALON = dye('#a07a5c', '#4b3530', '#1e1618')
const GORE = dye('#ff5a4a', '#a81a24', '#4a0810')
const LID = dye('#c98a90', '#7c4450', '#3a1e2a')
const MILK = glow('#b9c6cc')
const MILK_LIGHT = glow('#ffffff')
const THROAT = flat('#1c060e')

const HEAD: Vec = [0, 79, 17]
/** Odpoczywając, wrona patrzy bokiem, jednym białym okiem; do ciosu odwraca się dziobem. */
const ASKANCE = 0.72
/** Wielka łapa: uniesiona przed siebie, zamach nad łeb i cios w gracza. */
const PAW: readonly [Vec, Vec, Vec] = [[19, 47, 21], [23, 84, 8], [3, 50, 36]]

/** Jedno pióro: płaska, zwężona wstęga od nasady do czubka, wygięta w `bow`. */
function feather(m: Model, root: Vec, tip: Vec, wide: number, bow: Vec, material: Dye, across: Vec = [1, 0, 0]): void {
  const line = [0, 0.3, 0.72, 1].map((t) => add(between(root, tip, t), bow, arc(t)))
  const reach = [0.55, 1, 0.86, 0.1].map((part) => part * wide)
  m.ribbon(line.map((p, i) => add(p, across, -reach[i])), line.map((p, i) => add(p, across, reach[i])), material)
}

/** Strzępiaste pióro na głowie albo szyi: wąski szpic. */
const wisp = (m: Model, root: Vec, tip: Vec, thick: number, material: Dye) => m.tube([root, between(root, tip, 0.55), tip], [[thick, thick * 0.6], [thick * 0.85, thick * 0.5], 0.1], material, { sides: 4 })

/** Dłoń o czterech długich palcach z zakrzywionymi szponami. Palce idą w kierunku `down`, a wierzch patrzy na `front`. */
function talons(m: Model, wrist: Vec, down: Vec, front: Vec, { size, spread, curl }: { size: number; spread: number; curl: number }): void {
  m.along(wrist, [-down[0], -down[1], -down[2]], front, () => {
    m.tube([[0, 1, 0], [0, -4, 0.5], [0, -7, 0.4]], [[1.7, 1.4], [3, 1.5], [2.8, 1.3]], HIDE, { sides: 6 })
    for (const [i, x] of [-2.4, -0.8, 0.8, 2.4].entries()) {
      const long = [0.88, 1, 0.97, 0.82][i]
      const open = x * (1 + spread)
      const joint: Vec = [mix(x, open, 0.6), -6.6 - 6 * long, 3.2 - curl]
      const tip: Vec = [open * 1.08, joint[1] - 5.6 * long * (1 - curl * 0.45), 1.6 - curl * 5]
      m.tube([[x, -6.6, 0.8], joint], [1.15, 0.95], HIDE, { sides: 5 })
      m.ball(joint, [1.35, 1.35, 1.35], HIDE, 5)
      m.tube([joint, tip], [0.95, 0.85], HIDE, { sides: 5 })
      m.tube([tip, add(tip, [open * 0.05, -2.8, -0.6 - curl]), add(tip, [open * 0.06, -4.6 + curl, -3 - curl * 2])], [1, 0.8, 0.1], TALON, { sides: 4 })
    }
    m.tube([[2.2, -2, 0], [5 + spread, -5.4, 1.6], [5.6 + spread * 1.6, -9, 0.4]], [1.2, 1.05, 0.85], HIDE, { sides: 5 })
    m.tube([[5.6 + spread * 1.6, -9, 0.4], [5.6 + spread * 1.6, -12.4, -2]], [0.9, 0.1], TALON, { sides: 4 })
  }, size)
}

/** Stopa z rozcapierzonymi szponami. */
function paw(m: Model, [x, y, z]: Vec, side: number): void {
  m.tube([[x, y + 2, z - 2], [x + side * 0.6, y + 0.4, z + 4]], [[2.2, 1.8], [3.2, 1.5]], HIDE, { sides: 5 })
  for (const toe of [-2.4, 0, 2.4]) {
    const knuckle: Vec = [x + side * 0.6 + toe * 1.3, y + 0.8, z + 8]
    m.tube([[x + side * 0.6 + toe * 0.8, y + 0.6, z + 3.4], knuckle], [1.3, 1], HIDE, { sides: 5 })
    m.tube([knuckle, add(knuckle, [toe * 0.2, 0.2, 2.4]), add(knuckle, [toe * 0.3, -2.4, 4.6])], [1, 0.8, 0.1], TALON, { sides: 4 })
  }
}

/** Kończyna z mięśniem nad stawem. */
function limb(m: Model, points: readonly Vec[], radii: readonly number[]): void {
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    m.tube([a, between(a, b, 0.35), b], [radii[i - 1], radii[i - 1] * (i === points.length - 1 ? 0.95 : 1.1), radii[i]], HIDE, { sides: 6 })
    if (i < points.length - 1) m.ball(b, [radii[i] * 1.15, radii[i] * 1.15, radii[i] * 1.15], HIDE, 6)
  }
}

/** Białe, ślepe oczy po bokach głowy; `stare` wytrzeszcza je do przodu. */
function zeberEyes(m: Model, stare = 0): void {
  for (const side of SIDES) {
    m.ball([side * mix(5.1, 4.5, stare), mix(1.8, 2.8, stare), mix(3.6, 6.9, stare)], [mix(1.5, 1.9, stare), 2.1, mix(2.1, 1.6, stare)], MILK, 8)
    m.ball([side * mix(6, 4.6, stare), mix(2.5, 3.3, stare), mix(4.1, 8.2, stare)], [0.7, 0.8, 0.8], MILK_LIGHT, 5)
  }
}

/** Łeb wrony: nastroszone pióra, ślepe oko w różowej obwódce i długi, rozwarty dziób. */
function head(m: Model, jaw: number, dead: boolean, stare = 0): void {
  m.loft([
    { y: -6.4, rx: 4.4, rz: 5, z: -0.6 },
    { y: -2.6, rx: 5.5, rz: 6.8, z: 0.4 },
    { y: 1.6, rx: 5.7, rz: 7.2, z: 0.4 },
    { y: 5, rx: 4.4, rz: 5.8, z: -0.4 },
    { y: 7, rx: 1.8, rz: 2.8, z: -1.2 },
  ], 9, QUILL)
  // Żuchwa na zawiasie, a pod nią różowa skóra.
  m.within([0, -1.8, 3], [0.1 + jaw * 0.62, 0, 0], () => {
    m.tube([[0, -1.4, 0], [0, -1.7, 8], [0, -1.2, 15], [0, -0.3, 21]], [[3.1, 1.5], [2.4, 1.3], [1.5, 0.9], [0.15, 0.15]], BEAK, { sides: 6, front: [0, 1, 0] })
    m.tube([[0, -0.3, 1], [0, -0.4, 8], [0, 0.1, 15]], [[2.5, 0.7], [1.8, 0.6], [0.7, 0.3]], GAPE, { sides: 5, front: [0, 1, 0] })
    m.tube([[0, 0.6, 2], [0, 1.1 + jaw, 8], [0, 0.6 + jaw * 2.4, 13]], [[1.1, 0.6], [0.9, 0.5], 0.15], GAPE, { sides: 4, front: [0, 1, 0] })
  })
  m.ball([0, -1.6 - jaw * 1.4, 5], [3.3, 1.5 + jaw * 2.6, 3.4], THROAT, 8)
  m.within([0, 0.2, 4], [-jaw * 0.2, 0, 0], () => {
    m.tube([[0, 0, 0], [0, 1.3, 7], [0, 1, 15], [0, -0.6, 21], [0, -3, 25]], [[3.7, 2.7], [3, 2.4], [2.1, 1.7], [1.2, 1], [0.12, 0.12]], BEAK, { sides: 7, front: [0, 1, 0] })
    m.tube([[0, -1.9, 1], [0, -1, 8], [0, -0.7, 14]], [[2.6, 0.5], [2, 0.5], [0.9, 0.3]], GAPE, { sides: 5, front: [0, 1, 0] })
    for (const side of SIDES) {
      m.ball([side * 2.4, 2.1, 6], [0.5, 0.7, 1.5], THROAT, 5)
      // Szczecina nad nozdrzami.
      for (const late of [0, 1.3]) wisp(m, [side * (1.6 + late), 2.6 - late, 0], [side * (1.7 + late), 3.2 - late, 7.4 - late], 1, QUILL)
    }
  })
  for (const side of SIDES) {
    m.ball([side * mix(4.5, 4.1, stare), mix(1.8, 2.8, stare), mix(3.6, 5.8, stare)], [mix(1.5, 2.2, stare), 2.9, mix(2.9, 2, stare)], LID, 8)
    wisp(m, [side * 3.6, 5.2, 6.4], [side * 6.2, 4, -0.6], 1.3, PLUME)
    if (dead) m.ball([side * 5.1, 1.8, 3.6], [1.4, 2, 2], HOLLOWS, 7)
  }
  if (!dead) zeberEyes(m, stare)
  // Nastroszony czub i kark.
  for (let i = 0; i < 17; i++) {
    const a = ((i % 9) - 4) * 0.42
    const high = i < 9 ? 1 : 0
    const root: Vec = [Math.sin(a) * 4.4, 2.6 + high * 3.2 - Math.abs(a) * 1.1, -2.4 - Math.cos(a) * 2.6]
    wisp(m, root, [Math.sin(a) * (6.6 + hash2(i, 61) * 1.6), root[1] - 1.6 + high * 2.6 - hash2(i, 62) * 2.6, root[2] - 5.6 - hash2(i, 63) * 3.4], 1.25, i % 3 ? QUILL : PLUME)
  }
}

/** Szyja w kapturze czarnych piór, które ku piersi bieleją; `from` to łeb, a `to` – pierś. */
function neck(m: Model, from: Vec, to: Vec, time: number): void {
  const bend = add(between(from, to, 0.5), [0, 0, -1.6])
  m.tube([from, bend, to], [5, 5.2, 7.4], DOWN, { sides: 8 })
  for (let row = 0; row < 5; row++) {
    const t = row / 4.6
    const at = between(between(from, bend, t), between(bend, to, t), t)
    const wide = mix(5.2, 7.6, t)
    for (let i = 0; i < 9; i++) {
      const a = ((i + (row % 2) * 0.5) / 9) * Math.PI * 2
      const long = 8 + hash2(i, 71 + row) * 4.6
      const ruffle = Math.sin(time * 2.2 + i + row) * 0.3
      wisp(m, add(at, [Math.sin(a) * wide * 0.86, 2, Math.cos(a) * wide * 0.86]), add(at, [Math.sin(a) * (wide * 1.12 + 1 + ruffle), 2 - long, Math.cos(a) * (wide * 1.12 + 1)]), 1.9, row < 3 || (row === 3 && i % 2) ? (i % 4 ? QUILL : PLUME) : DOWN)
    }
  }
}

/** Skrzydło: ramię wznosi się nad grzbiet, a z niego w trzech warstwach zwisają pióra. `flare` rozkłada je na boki. */
function wing(m: Model, side: 1 | -1, flare: number, droop: number, time: number): void {
  const sway = Math.sin(time * 1.7 + side) * 0.8
  const root: Vec = [side * 7, 60, -8]
  const elbow: Vec = [side * mix(15, 20, flare), mix(78, 46, droop), -18]
  const wrist: Vec = [side * mix(25, 34, flare), mix(mix(98, 101, flare), 52, droop), -11]
  m.tube([root, elbow, wrist], [[4.2, 3.4], [3.4, 2.8], [2.6, 2.2]], QUILL, { sides: 6 })
  m.ball(wrist, [3, 3, 2.8], PLUME, 6)
  const layer = (count: number, seed: number, long: number, wide: number, lift: number, material: readonly Dye[]) => {
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1)
      // Od nadgarstka wzdłuż ramienia aż do barku.
      const from = t < 0.62 ? between(wrist, elbow, t / 0.62) : between(elbow, root, (t - 0.62) / 0.38)
      const fan = mix(mix(11, 15, flare), -3, t)
      const fall = long * mix(1, 0.62, t) * (0.9 + hash2(i, seed) * 0.16) * mix(1, 0.56, droop)
      const tip: Vec = [from[0] + side * (fan + sway * (1 - t)), Math.max(2, from[1] - fall), from[2] - 5 + lift]
      feather(m, add(from, [0, 1.4, lift * 0.6]), tip, wide, [side * 1.6, 0, 1.6], material[i % material.length])
    }
  }
  layer(11, 81, 82, 3.1, 0, [QUILL, QUILL, PLUME])
  layer(9, 82, 46, 2.9, 2, [PLUME, QUILL])
  layer(8, 83, 22, 2.6, 3.6, [QUILL, PLUME])
}

export function buildZeber(m: Model, { jaw, swipe, flare, dead, dizzy, run, fit, drink, rage, time }: Sculpted): void {
  // Ptasie ruchy drapieżnika: zastyga bez drgnienia, a potem jednym szarpnięciem zmienia pozycję.
  const beat = Math.floor((time * SKETCH_FPS) / 5)
  const jolt = (salt: number) => (hash2(beat, salt) * 2 - 1) * fit * 0.5
  /** Bieg: łapy idą na przemian, każda w swoim rytmie. */
  const pace = (late: number) => Math.max(0, Math.sin(time * 19 + late)) * 9 * run
  const breath = dead ? 0 : Math.sin(time * 2.4)
  const droop = dead ? 1 : dizzy * 0.35
  // Tylne nogi: kolano do przodu, pięta do tyłu, jak u psa.
  for (const side of SIDES) {
    const lift = footLift(side, dizzy, time) + pace(side * 1.6)
    limb(m, [[side * 6.4, 43, -29], [side * 11.4, 27 + lift * 0.5, -20], [side * 11, 14 + lift, -34], [side * 11.6, 3 + lift, -28]], [6, 3.6, 2.5, 2])
    paw(m, [side * 11.6, lift, -28], side)
  }
  const sink = footLift(-1, dizzy, time) + pace(3.1)
  m.bent([0, 42, -28], [leanOf(swipe) * 0.34 - breath * 0.008 + drink * 0.34 + rage * 0.2 + jolt(161) * 0.07, jolt(162) * 0.08, jolt(163) * 0.1], () => {
    // Długi, blady ogon podwija się pod skrzydło.
    m.tube([[0, 45, -32], [-5, 35, -42], [-15, 21, -48], [-27, 12, -46], [-35, 9, -38]], [5, 3.8, 2.8, 1.8, 0.3], HIDE, { sides: 6 })
    wing(m, -1, flare, droop, time)
    wing(m, 1, flare, droop, time)

    // Grzbiet, zapadnięty brzuch i wysoka klatka piersiowa.
    m.tube([[0, 44, -35], [0, 44, -25], [0, 47, -13], [0, 51, -3], [0, 56, 3], [0, 64, 6]], [[5.4, 6], [7.2, 7.4], [6.6, 7.6], [9.8, 11.6], [9.8, 10], [6.4, 6]], HIDE, { sides: 9, front: [0, 1, 0.2] })
    m.ball([0, 53 + breath * 0.3, 3.4], [8.6, 10.4, 7.6], HIDE, 9)
    // Żebra i mostek rysują się pod skórą.
    for (const side of SIDES) {
      for (let i = 0; i < 4; i++) m.tube([[side * 1.4, 55 - i * 3.6, 10.9 - i * 0.7], [side * 5.8, 54 - i * 3.5, 8.9 - i * 0.6], [side * 8.9, 55.4 - i * 3.3, 3]], [0.5, 0.85, 0.4], i % 2 ? HOLLOWS : HIDE, { sides: 4 })
      m.tube([[side * 1, 61, 9.6], [side * 6, 62, 8], [side * 10.4, 59, 2]], [1, 1.4, 1.8], HIDE, { sides: 5 })
    }
    // Czarne kosmyki pod brzuchem i na karku.
    for (let i = 0; i < 9; i++) {
      const z = -4 - (i >> 1) * 4.4
      const x = (i % 2 ? 1 : -1) * 3.4
      wisp(m, [x, 42, z], [x * 1.3, 31 - hash2(i, 91) * 5, z - 1], 2, i % 3 ? QUILL : PLUME)
    }

    // Lewa przednia noga stoi, a prawa łapa sięga po gracza.
    limb(m, [[-9.4, 56, 1], [-15, 37, -6], [-12, 17 + sink, 4], [-12, 3 + sink, 2]], [5, 3.4, 2.5, 2.1])
    paw(m, [-12, sink, 2], -1)
    const [from, to, t] = swipe < 0.5 ? [PAW[0], PAW[1], swipe * 2] : [PAW[1], PAW[2], swipe * 2 - 1]
    const hand = dead ? ([16, 28, 16] as const) : add(between(from, to, t), [0, breath * 0.6, 0])
    const shoulder: Vec = [9.8, 56, 1]
    limb(m, [shoulder, jointOf(shoulder, hand, 20, 21, [0.9, -1, -0.5]), hand], [5, 3, 1.9])
    const reach = Math.min(1, swipe * 2)
    talons(m, hand, [mix(0.16, -0.1, reach), mix(-0.3, -0.16, reach), 1], [0, 1, 0.3], { size: 1.02, spread: 0.4 + reach * 0.9, curl: mix(0.75, 0.2, reach) })

    // Para małych, niemal ludzkich rąk zwisa z piersi i bez przerwy przebiera palcami.
    for (const side of SIDES) {
      const wrist: Vec = [side * (4.6 + jolt(164 + side) * 2), 39 + Math.sin(time * 3.1 + side * 1.4) * 1.6, 16.6 + jolt(166 + side) * 2]
      limb(m, [[side * 6.2, 60, 7.4], jointOf([side * 6.2, 60, 7.4], wrist, 14, 13, [side, -0.2, 0.3]), wrist], [2.7, 1.9, 1.3])
      const palm = add(wrist, [0, -3.4, 1.4])
      m.tube([wrist, palm], [[1.7, 1.4], [2.1, 1.3]], HIDE, { sides: 5 })
      for (const [i, x] of [-1.5, -0.3, 0.9].entries()) {
        const curl = Math.sin(time * 9 + i * 1.7 + side) * 1.4
        m.tube([add(palm, [x, 0, 0.4]), add(palm, [x * 1.4, -4, 2 + curl * 0.5]), add(palm, [x * 1.5, -7.6, 0.6 + curl])], [0.72, 0.66, 0.5], HIDE, { sides: 4 })
        m.tube([add(palm, [x * 1.5, -7.6, 0.6 + curl]), add(palm, [x * 1.5, -10, -0.8 + curl])], [0.5, 0.1], i % 2 ? TALON : GORE, { sides: 4 })
      }
    }

    const at = add(between(between(HEAD, [0, 66, 31], rage), [0, 33, 33], drink), [jolt(168) * 2.4, jolt(169) * 1.6, 0])
    neck(m, add(at, [0, -3, -1]), [0, 61, 4.6], time)
    const glance = dead ? 0.2 : mix(ASKANCE, 0.03, Math.min(1, swipe * 2 + flare * 0.4 + rage * 1.4))
    const nods = drink * (0.95 + Math.sin(time * 7) * 0.16)
    m.within(at, reeling([dead ? 0.5 : mix(-0.06, 0.16, Math.min(1, swipe * 2)) + nods + jolt(170) * 0.3, glance * (1 - drink) + jolt(171) * 0.6, (dead ? 0.5 : 0) + jolt(172) * 0.8], dizzy, time), () => {
      head(m, jaw, dead, rage)
      // Dziób ocieka krwią, którą pił z podłogi.
      if (!dead && drink > 0.3) m.tube([[0, -2, 18], [0, -3.6, 21], [0, -7, 22]], [[1.2, 0.7], [0.9, 0.7], 0.2], GORE, { sides: 5 })
    })
  })
}

/** Same oczy, na wysokości głowy. */
export const zeberLurks = (m: Model): void => m.within(HEAD, [0, 0, 0], () => zeberEyes(m))

// ---------- Skok w twarz ----------

const bust = new Model()
const BUST_UNIT = 0.0062

/**
 * Łeb i szpony tuż przed oczami gracza. `near` mówi, jak daleko doskoczył (0 – majaczy w mroku, 1 – dziobem w twarz),
 * a `jaw` – jak szeroko rozwarł dziób. Obraz jest przypięty do środka ekranu, więc straszy tak samo w każdym pokoju.
 */
export function drawLunge(target: Surface, lens: Lens, height: number, near: number, jaw: number, time: number, options: RenderOptions, over = false): void {
  const away = mix(0.62, 0.2, near)
  // Zwieszony ze stropu wsuwa się w kadr od góry, do góry nogami.
  const fall = (height * (over ? mix(-0.55, 0.4, Math.min(1, near * 1.25)) : 0.43) - lens.horizon) / lens.focal
  const up = lens.h - fall * away
  bust.begin(time, (lens.focal / away) * BUST_UNIT)
  const shiver = Math.sin(time * 41) * 0.035 * near * jaw
  bust.enter([0, 0, 0], [0, 0, over ? Math.PI : 0])
  bust.within([0, 0, 0], [(over ? -1 : 1) * (mix(0.1, -0.02, near) - Math.atan(fall)), mix(0.5, 0.05, near) * (over ? 0.3 : 1) + shiver, mix(0.3, -0.12, near) + shiver], () => {
    neck(bust, [0, -4, -2], [0, -26, -14], time)
    head(bust, jaw, false, near)
  })
  for (const side of SIDES) {
    const wrist: Vec = [side * mix(26, 19, near), mix(-34, -15, near), mix(-16, -2, near)]
    limb(bust, [[side * 30, -96, -30], [side * 33, -62, -20], wrist], [5, 3.6, 2.2])
    talons(bust, wrist, [side * -0.22, 1, 0.34], [0, 0.34, -1], { size: 1.25, spread: 1.1, curl: mix(0.1, 0.55, near) })
    // Za łbem otwierają się skrzydła.
    for (let i = 0; i < 14; i++) feather(bust, [side * (i * 1.6), -6 + (i % 3) * 2, -24 - (i % 2) * 3], [side * (4 + i * 5.4), 52 - i * 7.4 - (i % 2) * 9, -30 - (i % 2) * 4], 6.4, [0, 3, 0], i % 3 ? QUILL : PLUME, [0.5, side * 0.5, 0])
  }
  bust.leave()
  bust.paint(target, lens, { x: lens.x + lens.fx * away, y: lens.y + lens.fy * away, h: up, facing: Math.atan2(lens.fx, -lens.fy) + Math.PI, unit: BUST_UNIT }, options)
}

// ---------- Głowa zza muru i wrony ----------

/** Głowa wychylona zza muru po stronie `side` (1 – szyja ginie po prawej ręce patrzącego na nią). Nic nie robi, tylko patrzy. */
export function drawPeek(target: Surface, lens: Lens, place: { x: number; y: number; h: number; facing: number }, side: 1 | -1, time: number, options: RenderOptions): void {
  const unit = 0.0056
  const depth = Math.max(0.05, (place.x - lens.x) * lens.fx + (place.y - lens.y) * lens.fy)
  bust.begin(time, (lens.focal / depth) * unit)
  const twitch = hash2(Math.floor(time * 2.2), 191) > 0.72 ? (hash2(Math.floor(time * SKETCH_FPS), 192) - 0.5) * 0.7 : 0
  bust.within([0, 0, 0], [0.06, twitch * 0.4, side * 0.55 + twitch], () => {
    neck(bust, [side * 3, -3, -2], [side * 24, -16, -10], time)
    head(bust, 0.08 + Math.abs(twitch) * 0.5, false, 0.85)
  })
  // Kilka palców oplata krawędź przejścia.
  for (const y of [-20, -23.4, -26.8]) bust.tube([[side * 14, y, 2], [side * 6, y + 0.8, 5], [side * 2, y - 1.6, 3.6]], [1.2, 1, 0.2], HIDE, { sides: 5 })
  bust.paint(target, lens, { ...place, unit }, options)
}

/** Wrony są jaśniejsze od Zebera, inaczej zginęłyby w mroku. */
const CROW = dye('#7d8fae', '#47546e', '#222a3c')
const crow = new Model()

/** Wrona w locie: `flap` od −1 (skrzydła w dole) do 1. */
export function drawCrow(target: Surface, lens: Lens, place: { x: number; y: number; h: number; facing: number; turn: number; size: number }, flap: number, jaw: number, options: RenderOptions): void {
  const unit = 0.0042 * place.size
  const depth = Math.max(0.05, (place.x - lens.x) * lens.fx + (place.y - lens.y) * lens.fy)
  crow.begin(0, (lens.focal / depth) * unit)
  crow.tube([[0, 0, -11], [0, 0.6, -4], [0, 0.4, 4], [0, 1.4, 9]], [[3.4, 0.6], 3, 3.4, 2.4], CROW, { sides: 6 })
  crow.ball([0, 2.2, 10], [2.6, 2.6, 3], CROW, 6)
  crow.tube([[0, 2.4 + jaw, 12], [0, 2 + jaw * 1.6, 17.4]], [[1.3, 0.9], 0.2], BEAK, { sides: 5 })
  crow.tube([[0, 1.2, 12], [0, 0.4 - jaw * 2, 16.4]], [[1.1, 0.6], 0.2], BEAK, { sides: 5 })
  for (const side of SIDES) {
    crow.ball([side * 2, 3, 11.4], [0.7, 0.8, 0.8], MILK, 5)
    const wrist: Vec = [side * 11, 2 + flap * 8, 2]
    crow.ribbon([[side * 2, 1.6, 5], wrist, [side * 23, 1 + flap * 15, -2]], [[side * 2, 0.6, -5], [side * 11, 1 + flap * 7, -9], [side * 21, flap * 14, -9]], CROW)
    for (const t of [0.5, 0.75, 1]) feather(crow, between(wrist, [side * 23, 1 + flap * 15, -2], t - 0.4), [side * (12 + t * 13), flap * (8 + t * 8), -12 - t * 2], 1.9, [0, 0, 0], PLUME)
  }
  crow.paint(target, lens, { x: place.x, y: place.y, h: place.h, facing: place.facing, turn: place.turn, unit }, options)
}

// ---------- Zasłona z piór ----------

const screen = new Model()
const PLUMES = 9

/** Skrzydła zamykające przejście: pióra zjeżdżają spod łuku i zwierają się na środku. `shut`: 0 – otwarte, 1 – szczelne. */
export function drawFeatherGate(target: Surface, lens: Lens, { x, y, facing, half, top }: { x: number; y: number; facing: number; half: number; top: number }, shut: number, time: number, options: RenderOptions): void {
  const unit = 0.0062
  const depth = Math.max(0.05, (x - lens.x) * lens.fx + (y - lens.y) * lens.fy)
  screen.begin(time, (lens.focal / depth) * unit)
  const [wide, tall] = [half / unit, top / unit]
  for (const layer of [0, 1]) {
    for (let i = 0; i < PLUMES; i++) {
      for (const side of SIDES) {
        const t = (i + layer * 0.5) / PLUMES
        const ruffle = Math.sin(time * 1.9 + i * 0.8 + side) * 0.9 * shut
        // Nasady siedzą na łuku, a czubki krzyżują się na środku.
        const root: Vec = [side * wide * (1.06 - t * mix(0.2, 1, shut)), tall * (1.02 - (1 - t) ** 2 * 0.3), layer * 2.4]
        const tip: Vec = [side * wide * mix(1.15, 0.94 - t * 1.08, shut) + ruffle, mix(root[1] - 12, 0.5 + hash2(i, 95 + layer) * 5, shut), 2 + layer * 3]
        feather(screen, root, tip, 3.9, [side * 1.5, 0, 2.4], (i + layer) % 3 === 0 ? PLUME : QUILL)
      }
    }
  }
  screen.paint(target, lens, { x, y, h: 0, facing, unit }, options)
}

// ---------- Skarb ----------

const hoard = new Model()
const GOLD = dye('#ffe98a', '#e0a526', '#8a561c')
const COIN = dye('#fff3a8', '#f0c040', '#9c6a20')
const JEWELS = [dye('#ff9aa0', '#d92b3f', '#6a0f22'), dye('#9ad8ff', '#2f7fd6', '#123a78'), dye('#a8ffb8', '#2fb35a', '#0f5230')]
export const HOARD_UNIT = 0.0046

/** Skarb bossa: złota korona pełna monet i klejnotów, która sama świeci. */
export function drawHoard(target: Surface, lens: Lens, at: { x: number; y: number; h: number; facing: number; size: number }, time: number, options: RenderOptions): void {
  const unit = HOARD_UNIT * at.size
  const depth = Math.max(0.05, (at.x - lens.x) * lens.fx + (at.y - lens.y) * lens.fy)
  hoard.begin(time, (lens.focal / depth) * unit)
  hoard.loft([{ y: 0, rx: 11, rz: 11 }, { y: 2.4, rx: 12.4, rz: 12.4 }, { y: 4, rx: 11.2, rz: 11.2 }, { y: 11, rx: 12.6, rz: 12.6 }], 12, GOLD, { capped: false })
  hoard.ball([0, 9, 0], [11, 4.6, 11], COIN, 9)
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4
    const far = 2 + (i % 5) * 1.9
    hoard.within([Math.sin(a) * far, 13.2 - far * 0.24, Math.cos(a) * far], [hash2(i, 7) - 0.2, a, hash2(i, 8) * 0.8], () => hoard.loft([{ y: -0.4, rx: 2.6, rz: 2.6 }, { y: 0.4, rx: 2.6, rz: 2.6 }], 7, i % 4 ? COIN : JEWELS[i % 3]))
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const [s, c] = [Math.sin(a), Math.cos(a)]
    const long = i % 2 ? 6 : 10
    hoard.tube([[s * 12.4, 10, c * 12.4], [s * 13.4, 12 + long * 0.6, c * 13.4], [s * 13.8, 11 + long, c * 13.8]], [[3.4, 0.9], [2, 0.8], 0.3], GOLD, { sides: 4, front: [s, 0, c] })
    hoard.ball([s * 14, 12 + long, c * 14], [1.4, 1.4, 1.4], i % 2 ? COIN : JEWELS[(i >> 1) % 3], 6)
    hoard.ball([s * 12.4, 6.4, c * 12.4], [1.9, 2.1, 1.9], JEWELS[i % 3], 6)
  }
  hoard.shine([0, 12, 0], 26, 0xff5adcff)
  hoard.paint(target, lens, { x: at.x, y: at.y, h: at.h, facing: at.facing, unit }, options)
}

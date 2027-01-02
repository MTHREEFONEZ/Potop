import { battleAxe, dagger, HELD, sabre } from './armory.ts'
import type { Figure } from './figures.ts'
import { add, between, dye, dyeOf, flat, jointOf, type Dye, type Model, type Vec } from './model.ts'
import type { PlayerLook } from './palette.ts'
import type { BodyPose } from './poses.ts'

// Wspólne kawałki ciał graczy: dłonie, ręce, oczy, broń i świeca.

const WAX = dye('#fff6da', '#eacb9a', '#a9794f')
const WHITE = flat('#ffffff')
export const INK = flat('#150d29')

/** Płomień świecy trzymanej w ręce. */
export const FIGURE_FLAME: Vec = [18, 67.5, 11]
/** Gdzie w układzie modelu jest teraz płomień: świeca pochyla się razem z ciałem. */
export const flameSpot: { at: Vec } = { at: FIGURE_FLAME }

export const SIDES = [-1, 1] as const
/** Dokąd sięga dłoń w tym ułożeniu ciała: `calm` to jej zwykłe miejsce, a `lying` – to u leżącego. */
export function handOf({ arms, brace, limp }: BodyPose, side: 1 | -1, calm: Vec, lying: Vec): Vec {
  const raised = between(calm, [side * 25, 72, 5], arms)
  return between(between(raised, [side * 13, 43, 14], brace), lying, limp)
}

export const accentOf = ({ light, main, dark }: PlayerLook): Dye => dyeOf([light, main, dark])

/** Oko z ciężką górną powieką. */
export function eye(m: Model, at: (x: number, y: number) => Vec, x: number, y: number, side: number, iris: Dye, open: boolean): void {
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
export function fist(m: Model, at: Vec, skin: Dye, size: number): void {
  m.ball(at, [size, size * 0.95, size], skin, 6)
  m.tube([add(at, [-size * 0.5, -size * 0.1, size * 0.8]), add(at, [size * 0.45, size * 0.35, size * 0.95])], [size * 0.32], skin, { sides: 4 })
}

/** Ręka: ramię, przedramię i pięść; zwraca łokieć. */
export function arm(m: Model, side: number, shoulder: Vec, hand: Vec, long: number, [upper, middle, wrist]: Vec, sleeve: Dye, forearm: Dye): Vec {
  const elbow = jointOf(shoulder, hand, long, long, [side, -0.45, -0.55])
  m.merged(() => {
    m.ball(shoulder, [upper * 1.08, upper, upper], sleeve, 6)
    m.tube([shoulder, elbow], [upper, middle], sleeve, { sides: 6 })
  })
  m.tube([elbow, hand], [middle * 0.94, wrist], forearm, { sides: 6 })
  return elbow
}

/** Dłoń z bronią w tym miejscu cięcia: znad ramienia w dół i na skos. */
export const cutAt = (swing: number): Vec => between([-17, 62, 2], [-6, 44, 17], swing)

export function blade(m: Model, hand: Vec, { kind, swing }: NonNullable<Figure['blade']>): void {
  if (kind === 'claws') return
  if (kind.startsWith('pistol') || kind === 'lance' || kind === 'pick' || kind === 'torch' || kind === 'wrecker') {
    m.along(hand, between([-0.35, 1, -0.25], [0.35, -0.15, 1], swing), [0.3, 0.4, 1], () => HELD[kind](m), kind === 'pick' ? 0.5 : kind === 'wrecker' ? 0.52 : 0.42)
    return
  }
  m.along(hand, between([-0.35, 1, -0.25], [0.35, -0.15, 1], swing), [0.3, 0.4, 1], () => (kind === 'sword' ? sabre(m) : kind === 'axe' ? battleAxe(m) : dagger(m)), kind === 'axe' ? 0.72 : 1)
}

/** Opaska w poprzek ręki albo nogi, między dwoma miejscami odcinka (0–1). */
export function band(m: Model, from: Vec, to: Vec, [start, end]: readonly [number, number], radius: number, material: Dye): void {
  m.tube([between(from, to, start), between(from, to, end)], [radius], material, { sides: 6 })
}

export function candleIn(m: Model, hand: Vec): void {
  const [x, y, fz] = hand
  const [fx, fy] = [x, y + 15.5]
  flameSpot.at = m.at([fx, fy, fz])
  m.tube([[x, y - 2, fz], [fx, fy - 2, fz]], [2, 1.8], WAX, { sides: 5 })
  m.tube([[fx, fy - 2.4, fz], [fx, fy + 0.4, fz]], [0.4], INK, { sides: 4 })
}

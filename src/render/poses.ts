import type { BodyKind } from '../game/types.ts'

// Ruch ciała: upadek, wstawanie, oberwanie i uniki. Te same przebiegi prowadzą sylwetkę
// oglądaną z zewnątrz (`BodyPose`) i oczy tego, kto gra (`Glimpse`), więc zawsze zgadzają się w czasie.

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const smooth = (t: number): number => {
  const c = clamp01(t)
  return c * c * (3 - 2 * c)
}
const arc = (t: number): number => Math.sin(clamp01(t) * Math.PI)
/** Szybko w górę, chwila na szczycie i z powrotem. */
const hold = (t: number, rise: number, fall: number): number => smooth(t / rise) * (1 - smooth((t - fall) / (1 - fall)))

/** Ułożenie ciała; same zera to spokojna, wyprostowana postać. Kąty w radianach. */
export interface BodyPose {
  /** 0 – stoi, 1 – leży na plecach. */
  down: number
  /** 0–1: jak głęboko ugięte są kolana. */
  crouch: number
  /** 0–1: jak nisko klęczy; dodaje się do ugiętych kolan. */
  kneel: number
  /** Tułów w pasie: do przodu i na bok. */
  pitch: number
  roll: number
  /** Głowa względem tułowia: dodatnio – broda do piersi. */
  head: number
  /** 0–1: ręce wyrzucone w górę i na boki. */
  arms: number
  /** 0–1: ręce podpierają się o ziemię. */
  brace: number
  /** 0–1: ciało bezwładne jak u leżącego. */
  limp: number
  /** 0–1: powyżej połowy oczy są zamknięte. */
  shut: number
  /** Obrót całego ciała wokół środka: salto i przewrót na bok. */
  flip: number
  tumble: number
}

export const UPRIGHT: BodyPose = { down: 0, crouch: 0, kneel: 0, pitch: 0, roll: 0, head: 0, arms: 0, brace: 0, limp: 0, shut: 0, flip: 0, tumble: 0 }
export const LYING: BodyPose = { ...UPRIGHT, down: 1, limp: 1, shut: 1 }

type Key<T> = readonly [t: number, values: Partial<T>]

/** Wartości między klatkami kluczowymi; czego klatka nie podaje, to jest zerem. */
function between<T extends object>(rest: T, keys: readonly Key<T>[], t: number): T {
  const next = keys.findIndex(([at]) => at > t)
  const [from, to] = next < 0 ? [keys[keys.length - 1], keys[keys.length - 1]] : [keys[Math.max(0, next - 1)], keys[next]]
  const part = to[0] === from[0] ? 0 : smooth((t - from[0]) / (to[0] - from[0]))
  const out = { ...rest }
  for (const name of Object.keys(rest) as (keyof T)[]) {
    const [a, b] = [(from[1][name] ?? rest[name]) as number, (to[1][name] ?? rest[name]) as number]
    out[name] = (a + (b - a) * part) as T[keyof T]
  }
  return out
}

/** Cios odrzuca w tył, kolana miękną, postać klęka, a potem przewraca się na plecy i jeszcze raz odbija od ziemi. */
const FALL: readonly Key<BodyPose>[] = [
  [0, {}],
  [0.12, { pitch: -0.4, crouch: 0.15, arms: 0.85, head: -0.4 }],
  [0.27, { pitch: 0.3, crouch: 0.4, arms: 0.3, roll: 0.14, head: 0.3 }],
  [0.42, { pitch: 0.5, crouch: 1, kneel: 1, limp: 0.3, head: 0.5 }],
  [0.54, { pitch: 0.2, crouch: 1, kneel: 1, limp: 0.45, roll: -0.12, head: 0.2 }],
  [0.74, { down: 1, crouch: 0.2, arms: 0.5, limp: 0.5, head: -0.2 }],
  [0.81, { down: 0.92, pitch: 0.18, limp: 0.8 }],
  [0.9, { down: 1, limp: 1, shut: 0.2 }],
  [1, { down: 1, limp: 1, shut: 1 }],
]

/** Otwiera oczy, siada, podpiera się rękami, klęka i chwiejnie staje. */
const RISE: readonly Key<BodyPose>[] = [
  [0, { down: 1, limp: 1, shut: 1 }],
  [0.1, { down: 1, limp: 0.9, head: 0.3 }],
  [0.32, { down: 0.97, limp: 0.15, pitch: 1.05, brace: 0.3, head: 0.1 }],
  [0.4, { down: 0.95, pitch: 0.95, brace: 0.5, roll: 0.14, head: 0.35 }],
  [0.58, { down: 0.1, crouch: 1, kneel: 1, pitch: 0.85, brace: 1, head: 0.2 }],
  [0.7, { crouch: 1, kneel: 0.7, pitch: 0.7, brace: 0.9, head: -0.3 }],
  [0.88, { crouch: 0.15, pitch: 0.12, roll: 0.12, head: 0.1 }],
  [0.95, { crouch: 0.05, roll: -0.05 }],
  [1, {}],
]

/** Cios w tył, zgięcie wpół i powrót do gardy. */
const HURT: readonly Key<BodyPose>[] = [
  [0, {}],
  [0.09, { pitch: -0.5, crouch: 0.2, arms: 0.95, head: -0.5, roll: 0.24 }],
  [0.2, { pitch: -0.3, crouch: 0.3, arms: 0.7, head: -0.1, roll: 0.3 }],
  [0.42, { pitch: 0.55, crouch: 0.5, arms: 0.1, head: 0.5, roll: -0.08 }],
  [0.68, { pitch: 0.3, crouch: 0.3, head: 0.2 }],
  [1, {}],
]

export const fallPose = (t: number): BodyPose => between(UPRIGHT, FALL, clamp01(t))
export const risePose = (t: number): BodyPose => between(UPRIGHT, RISE, clamp01(t))
/** Tyle ms trwa otrząsanie się po ciosie. */
export const HURT_TIME = 950

/** `force` 0–1 to siła ciosu, a `way` mówi, w którą stronę skręca tułów. */
export function hurtPose(elapsed: number, force: number, way: 1 | -1): BodyPose {
  const pose = between(UPRIGHT, HURT, clamp01(elapsed / HURT_TIME))
  for (const name of ['pitch', 'crouch', 'arms', 'head', 'roll'] as const) pose[name] *= force
  pose.roll *= way
  return pose
}

// ---------- Uniki ----------

/** duck – przysiad, roll – przewrót bokiem, spin – piruet z zejściem, back – odskok w tył, mist – mgła, sink – zapadnięcie się w ziemię. */
export type Dodge = 'duck' | 'roll' | 'spin' | 'back' | 'mist' | 'sink'

const DODGES: Record<BodyKind, readonly Dodge[]> = {
  kmicic: ['duck', 'roll', 'back', 'spin'],
  szamanka: ['spin', 'duck', 'back'],
  dama: ['mist', 'sink', 'spin'],
  lowca: ['roll', 'duck', 'back'],
  bestia: ['back', 'duck', 'spin'],
  papug: ['back', 'spin', 'duck', 'roll'],
  wernyhora: ['duck', 'spin', 'back'],
  spawacz: ['roll', 'duck', 'back', 'spin'],
  krasnal: ['roll', 'spin', 'back'],
}

/** Każdy kolejny unik w walce jest inny i idzie w drugą stronę. */
export const dodgeOf = (hero: BodyKind, attack: number): { kind: Dodge; way: 1 | -1 } => ({
  kind: DODGES[hero][(attack - 1) % DODGES[hero].length],
  way: attack % 2 ? 1 : -1,
})

/** Unik z zewnątrz: ułożenie ciała i przesunięcie w płytkach lochu. */
export interface DodgeMove {
  pose: BodyPose
  ahead: number
  side: number
  lift: number
  /** Obrót wokół własnej osi. */
  twist: number
  solid: number
}

export function dodgeMove(hero: BodyKind, kind: Dodge, way: 1 | -1, t: number): DodgeMove {
  const move: DodgeMove = { pose: { ...UPRIGHT }, ahead: 0, side: 0, lift: 0, twist: 0, solid: 1 }
  const { pose } = move
  const full = Math.PI * 2 * smooth(t / 0.82)
  switch (kind) {
    case 'duck': {
      const k = hold(t, 0.22, 0.6)
      Object.assign(pose, { crouch: k, pitch: 0.8 * k, head: -0.55 * k, brace: 0.45 * k, roll: 0.2 * k * way })
      move.side = 0.04 * k * way
      break
    }
    case 'roll': {
      const k = hold(t, 0.18, 0.74)
      Object.assign(pose, { crouch: k, pitch: 0.95 * k, head: 0.5 * k, brace: 0.5 * k, tumble: -full * way })
      move.side = 0.19 * arc(t / 0.95) * way
      break
    }
    case 'spin': {
      const k = hold(t, 0.25, 0.65)
      Object.assign(pose, { crouch: 0.35 * k, pitch: 0.18 * k, arms: 0.75 * k, roll: 0.3 * k * way })
      move.twist = full * way
      move.side = 0.16 * arc(t) * way
      move.lift = 0.03 * arc(t / 0.6)
      break
    }
    case 'back': {
      const k = hold(t, 0.2, 0.7)
      move.ahead = -0.17 * arc(t)
      if (hero === 'kmicic') {
        // Szlachcic popisuje się saltem.
        Object.assign(pose, { crouch: 0.8 * k, pitch: 0.7 * k, head: 0.4 * k, flip: -full })
        move.lift = 0.17 * arc(t / 0.84)
      } else {
        Object.assign(pose, { pitch: -0.5 * k, crouch: 0.35 * k, arms: 0.95 * k, head: 0.35 * k })
        move.lift = 0.085 * arc(t / 0.65)
      }
      break
    }
    case 'mist': {
      const k = hold(t, 0.22, 0.62)
      Object.assign(pose, { arms: 0.7 * k, head: -0.4 * k, roll: 0.35 * k * way })
      move.side = 0.21 * arc(t) * way
      move.solid = 1 - 0.86 * k
      break
    }
    case 'sink': {
      const k = hold(t, 0.28, 0.6)
      Object.assign(pose, { arms: k, head: -0.3 * k })
      move.lift = -0.25 * k
      move.solid = 1 - 0.35 * k
      break
    }
  }
  return move
}

// ---------- To samo z oczu ----------

/** Ruch głowy: przesunięcia w płytkach, kąty w radianach, `tilt` w ułamku wysokości ekranu (dodatnio – wzrok w dół). */
export interface Glimpse {
  /** 1 – oczy na zwykłej wysokości, 0 – na wysokości leżącego. */
  up: number
  ahead: number
  side: number
  roll: number
  tilt: number
  /** Skręt głowy na chwilę, poza tym, gdzie gracz patrzy. */
  twist: number
  /** 0–1: jak bardzo obraz się rozmywa. */
  blur: number
}

const LEVEL: Glimpse = { up: 1, ahead: 0, side: 0, roll: 0, tilt: 0, twist: 0, blur: 0 }

const FALL_SEEN: readonly Key<Glimpse>[] = [
  [0, {}],
  [0.12, { ahead: -0.06, tilt: -0.14, roll: 0.1, blur: 0.5 }],
  [0.27, { up: 0.86, side: 0.04, tilt: 0.12, roll: -0.12, blur: 0.25 }],
  [0.42, { up: 0.48, tilt: 0.2, roll: 0.08, blur: 0.35 }],
  [0.54, { up: 0.45, tilt: 0.08, roll: -0.1, side: -0.02, blur: 0.5 }],
  [0.74, { up: 0, tilt: -0.05, blur: 0.9 }],
  [0.81, { up: 0.13, tilt: -0.02, roll: 0.08, blur: 1 }],
  [0.9, { up: 0, blur: 1 }],
  [1, { up: 0, blur: 1 }],
]

const RISE_SEEN: readonly Key<Glimpse>[] = [
  [0, { up: 0, blur: 1 }],
  [0.1, { up: 0.04, blur: 0.9 }],
  [0.32, { up: 0.34, tilt: 0.14, roll: -0.08, blur: 0.65 }],
  [0.4, { up: 0.32, tilt: 0.2, roll: 0.07, side: 0.02, blur: 0.75 }],
  [0.58, { up: 0.5, tilt: 0.24, roll: 0.1, blur: 0.5 }],
  [0.7, { up: 0.58, tilt: 0.08, roll: -0.05, blur: 0.4 }],
  [0.88, { up: 1.03, tilt: -0.03, roll: -0.05, side: -0.025, blur: 0.15 }],
  [0.95, { up: 0.98, roll: 0.02, side: 0.01, blur: 0.05 }],
  [1, {}],
]

const HURT_SEEN: readonly Key<Glimpse>[] = [
  [0, {}],
  [0.07, { ahead: -0.07, side: 0.03, up: 0.96, roll: 0.24, tilt: -0.13, twist: 0.3, blur: 0.9 }],
  [0.2, { ahead: -0.09, side: 0.05, up: 0.88, roll: 0.13, tilt: -0.05, twist: 0.2, blur: 0.7 }],
  [0.42, { ahead: -0.06, side: 0.02, up: 0.76, roll: -0.09, tilt: 0.15, twist: -0.06, blur: 0.4 }],
  [0.68, { ahead: -0.03, up: 0.88, roll: 0.04, tilt: 0.05, blur: 0.15 }],
  [1, {}],
]

export const fallSeen = (t: number): Glimpse => between(LEVEL, FALL_SEEN, clamp01(t))
export const riseSeen = (t: number): Glimpse => between(LEVEL, RISE_SEEN, clamp01(t))

export function hurtSeen(elapsed: number, force: number, way: 1 | -1): Glimpse {
  const seen = between(LEVEL, HURT_SEEN, clamp01(elapsed / HURT_TIME))
  seen.up = 1 - (1 - seen.up) * force
  for (const name of ['ahead', 'tilt', 'blur'] as const) seen[name] *= force
  for (const name of ['side', 'roll', 'twist'] as const) seen[name] *= force * way
  return seen
}

/** `calm` – bez obracania całego obrazu, dla osób, które ograniczyły ruch w systemie. */
export function dodgeSeen(kind: Dodge, way: 1 | -1, t: number, calm: boolean): Glimpse {
  const seen = { ...LEVEL }
  switch (kind) {
    case 'duck': {
      const k = hold(t, 0.22, 0.6)
      return { ...seen, up: 1 - 0.75 * k, tilt: -0.07 * k, roll: 0.09 * k * way, side: 0.04 * k * way }
    }
    case 'roll': {
      const k = hold(t, 0.18, 0.74)
      return { ...seen, up: 1 - 0.8 * k, side: 0.17 * arc(t / 0.95) * way, roll: calm ? 0.15 * k * way : Math.PI * 2 * smooth(t / 0.82) * way, blur: 0.5 * k }
    }
    case 'spin': {
      const k = arc(t)
      return { ...seen, up: 1 - 0.12 * k, side: 0.16 * k * way, twist: -0.75 * k * way, roll: 0.2 * k * way, blur: 0.3 * k }
    }
    case 'back': {
      const k = arc(t / 0.65)
      return { ...seen, ahead: -0.15 * arc(t), up: 1 + 0.28 * k - 0.35 * arc((t - 0.6) / 0.4), tilt: -0.06 * k + 0.09 * arc((t - 0.55) / 0.45) }
    }
    case 'mist': {
      const k = hold(t, 0.22, 0.62)
      return { ...seen, side: 0.19 * arc(t) * way, up: 1 + 0.12 * k, roll: 0.07 * k * way, blur: k }
    }
    case 'sink': {
      const k = hold(t, 0.28, 0.6)
      return { ...seen, up: 1 - 1.05 * k, tilt: -0.1 * k, blur: 0.75 * k }
    }
  }
}

// ---------- Półprzytomny ----------

/** Rozmycie i powieki leżącego: obraz raz się ostrzy, raz odpływa, a oczy co chwilę ciężko się zamykają. */
export function dazeAt(time: number): { blur: number; lids: number } {
  const every = 3.6
  const turn = Math.floor(time / every)
  const now = time - turn * every
  const blink = (from: number, long: number) => hold((now - from) / long, 0.42, 0.5)
  // Co drugi raz oczy zamykają się dwa razy z rzędu.
  const shut = Math.max(blink(1.1, 1.05), turn % 2 ? blink(2.3, 0.6) * 0.85 : 0)
  const drift = 0.5 + 0.5 * Math.sin(time * 0.9 + Math.sin(time * 0.37) * 2)
  // Tuż po mrugnięciu wzrok jeszcze nie łapie ostrości.
  const after = 1 - smooth((now - 1.9) / 1.3)
  return { blur: Math.min(1, 0.4 + drift * 0.3 + (now > 1.6 ? after * 0.4 : 0)), lids: 0.72 + Math.sin(time * 1.3) * 0.04 - shut * 0.9 }
}

/** Powieki przy wstawaniu: rozchylają się i jeszcze raz ciężko opadają. */
export const risingLids = (t: number): number => -0.1 + 1.2 * smooth(t / 0.16) - arc((t - 0.22) / 0.12) * 0.95
/** Powieki przy upadku: zamykają się dopiero na ziemi. */
export const fallingLids = (t: number): number => 1.1 - 1.25 * smooth((t - 0.8) / 0.18)

import { DURATION, FINISH } from '../game/config.ts'
import { cellKey, tileAt } from '../game/dungeon.ts'
import { currentPlayer } from '../game/reducer.ts'
import type { Cell, GameState, MonsterKind, Phase } from '../game/types.ts'
import type { Act } from './acting.ts'
import type { Wielded } from '../game/reducer.ts'
import { arc, hopAt, mix, SIDES } from './anatomy.ts'
import { smooth } from './camera.ts'
import type { FoeStance } from './combat.ts'
import { CEILING, clearance, geometryOf } from './geometry.ts'
import type { Vec } from './model.ts'
import { UPRIGHT } from './poses.ts'
import { hash2 } from './spray.ts'

// Wykończeniówki: układ ciosów na każdego potwora, ruch obu ciał, rozrywanie modelu na części i ujęcia kamery.

/**
 * swing – młynek nad głową i walnięcie o ziemię raz z jednej, raz z drugiej strony, knee – kolano w brzuch,
 * trample – deptanie leżącego, slam – rzut o ścianę, ceiling – podrzut pod sam strop, kick – kopniak z wyskoku, stomp – zdeptanie głowy,
 * armLeft, armRight, legs, head – wyrwane kończyny i głowa, chest – rozdarta klatka piersiowa.
 */
export type Blow = 'swing' | 'knee' | 'trample' | 'slam' | 'ceiling' | 'kick' | 'stomp' | 'armLeft' | 'armRight' | 'legs' | 'head' | 'chest'

/**
 * Jak kończy potwór: burst – wybucha, split – przepołowiony od głowy w dół, sever – przecięty w pasie,
 * nail – wbity w ścianę, spike – nabity na strop, flat – zdeptany na placek, shred – rozszarpany na sztuki,
 * behead – ścięty, ash – spalony na popiół.
 */
export type Ending = 'burst' | 'split' | 'sever' | 'nail' | 'spike' | 'flat' | 'shred' | 'behead' | 'ash'
/** Zakończenia, do których gracz sięga po broń. */
const CUTTING: ReadonlySet<Ending> = new Set<Ending>(['split', 'sever', 'behead'])

export interface Fatality {
  /** Co krzyczy napis na ekranie. */
  name: string
  /** Po jednym ciosie na klawisz: długość musi się zgadzać z `FINISHERS`. */
  blows: readonly Blow[]
  end: Ending
}
/** Każdy potwór ma trzy własne wykończeniówki; przed walką nie wiadomo, która się trafi. */
export const FATALITIES: Record<MonsterKind, readonly [Fatality, Fatality, Fatality]> = {
  rat: [
    { name: 'ROZDEPTANY!', blows: ['trample', 'stomp'], end: 'flat' },
    { name: 'WBITY W MUR!', blows: ['swing', 'slam'], end: 'nail' },
    { name: 'ROZPRYŚNIĘTY!', blows: ['kick', 'ceiling'], end: 'burst' },
  ],
  licho: [
    { name: 'BEZ GŁOWY!', blows: ['armLeft', 'ceiling', 'knee'], end: 'behead' },
    { name: 'PRZEPOŁOWIONE!', blows: ['slam', 'swing', 'chest'], end: 'split' },
    { name: 'SPOPIELONE!', blows: ['kick', 'legs', 'armRight'], end: 'ash' },
  ],
  keeper: [
    { name: 'W DROBNY MAK!', blows: ['kick', 'armRight', 'chest'], end: 'burst' },
    { name: 'PRZEPOŁOWIONY!', blows: ['slam', 'knee', 'armLeft'], end: 'split' },
    { name: 'ROZSZARPANY!', blows: ['swing', 'ceiling', 'trample'], end: 'shred' },
  ],
  bies: [
    { name: 'ROZSZARPANY!', blows: ['ceiling', 'armLeft', 'slam', 'knee'], end: 'shred' },
    { name: 'NABITY NA STROP!', blows: ['swing', 'kick', 'armRight', 'trample'], end: 'spike' },
    { name: 'ROZSADZONY!', blows: ['slam', 'armLeft', 'armRight', 'chest'], end: 'burst' },
  ],
  wapierz: [
    { name: 'SPALONY NA POPIÓŁ!', blows: ['slam', 'armLeft', 'armRight', 'chest'], end: 'ash' },
    { name: 'PRZYBITY DO MURU!', blows: ['kick', 'ceiling', 'swing', 'knee'], end: 'nail' },
    { name: 'PRZECIĘTY W PASIE!', blows: ['knee', 'slam', 'armLeft', 'trample'], end: 'sever' },
  ],
  utopiec: [
    { name: 'PĘKŁ JAK BĄBEL!', blows: ['knee', 'ceiling', 'trample', 'chest'], end: 'burst' },
    { name: 'ROZCHLAPANY!', blows: ['slam', 'swing', 'armRight', 'stomp'], end: 'flat' },
    { name: 'WYSUSZONY NA WIÓR!', blows: ['armLeft', 'kick', 'legs', 'swing'], end: 'ash' },
  ],
  swordsman: [
    { name: 'PRZECIĘTY W PASIE!', blows: ['armRight', 'kick', 'slam', 'swing', 'knee'], end: 'sever' },
    { name: 'WBITY W MUR!', blows: ['knee', 'trample', 'kick', 'armLeft', 'ceiling'], end: 'nail' },
    { name: 'ROZSZARPANY!', blows: ['swing', 'armLeft', 'kick', 'armRight', 'chest'], end: 'shred' },
  ],
  axeman: [
    { name: 'ROZŁUPANY!', blows: ['kick', 'slam', 'armRight', 'armLeft', 'knee'], end: 'split' },
    { name: 'BEZ GŁOWY!', blows: ['swing', 'slam', 'ceiling', 'armLeft', 'kick'], end: 'behead' },
    { name: 'ROZERWANY!', blows: ['knee', 'legs', 'armRight', 'armLeft', 'head'], end: 'burst' },
  ],
  zeber: [
    { name: 'ZEBER ROZERWANY!', blows: ['slam', 'armLeft', 'armRight', 'ceiling', 'legs', 'chest'], end: 'burst' },
    { name: 'ZEBER PRZEPOŁOWIONY!', blows: ['knee', 'swing', 'kick', 'armLeft', 'ceiling', 'slam'], end: 'split' },
    { name: 'ZEBER NABITY NA STROP!', blows: ['kick', 'trample', 'slam', 'armRight', 'knee', 'swing'], end: 'spike' },
  ],
}
export const fatalityOf = ({ kind, style = 0 }: { kind: MonsterKind; style?: number }): Fatality => FATALITIES[kind][style]

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
/** Chwila ciosu, w której pięść, but albo mur trafia w ciało. */
export const HIT = 330
/** Na początku wykończeniówki świat gaśnie jeszcze w oczach gracza, a potem kamera przeskakuje na zewnątrz. */
export const CUT = 700
/** Chwila, w której ciało pęka. */
export const BURST = 240

export interface Finale {
  kind: MonsterKind
  /** Ciosy, które już spadły, i ten, który właśnie spada. */
  done: readonly Blow[]
  blow: Blow | null
  /** Milisekundy od początku etapu. */
  at: number
  /** Milisekundy od początku rozpadu; null, dopóki ciało trzyma się w całości. */
  gore: number | null
  /** Numer ujęcia kamery. */
  shot: number
  end: Ending
}

/** W chwili ciosu obraz na mgnienie zastyga, a potem nadrabia. */
const held = (t: number): number => (t < HIT ? t : t < HIT + 150 ? HIT + (t - HIT) * 0.2 : HIT + 30 + (t - HIT - 150) * 1.15)
/** Chwila rozpadu leci w zwolnionym tempie, a potem czas znów rusza. */
const slowed = (t: number): number => (t < BURST ? t : t < BURST + 1000 ? BURST + (t - BURST) * 0.24 : BURST + 240 + (t - BURST - 1000) * 1.1)

export function finaleOf(phase: Phase, elapsed: number): Finale | null {
  switch (phase.name) {
    case 'finish': {
      const { blows, end } = fatalityOf(phase)
      return { kind: phase.kind, done: blows.slice(0, phase.step), blow: null, at: elapsed, gore: null, shot: phase.step, end }
    }
    case 'blow': {
      const { blows, end } = fatalityOf(phase)
      return { kind: phase.kind, done: blows.slice(0, phase.step), blow: blows[phase.step], at: held(elapsed), gore: null, shot: phase.step + 1, end }
    }
    case 'gore': {
      const { blows, end } = fatalityOf(phase)
      return { kind: phase.kind, done: blows, blow: null, at: elapsed, gore: slowed(elapsed), shot: blows.length + 1, end }
    }
    case 'foeDead': {
      if (!phase.torn) return null
      const { blows, end } = fatalityOf(phase)
      return { kind: phase.kind, done: blows, blow: null, at: elapsed, gore: slowed(DURATION.gore + elapsed), shot: 0, end }
    }
    default:
      return null
  }
}

/** Czy patrzymy teraz z zewnątrz, kamerą filmową. */
export const isFilmed = (phase: Phase, elapsed: number): boolean => phase.name === 'blow' || phase.name === 'gore' || (phase.name === 'finish' && (phase.step > 0 || elapsed > CUT))

/** 0–1: jak bardzo zgasło wszystko dookoła. */
export function gloomOf(phase: Phase, elapsed: number): number {
  if (phase.name === 'finish') return phase.step > 0 ? 1 : smooth(elapsed / (FINISH.stun * 0.5))
  if (phase.name === 'foeDead') return phase.torn ? 1 - smooth(elapsed / 800) : 0
  return phase.name === 'blow' || phase.name === 'gore' ? 1 : 0
}

/** Ciosy, po których tryska najwięcej krwi. */
const BLOODY: ReadonlySet<Blow> = new Set<Blow>(['stomp', 'trample', 'armLeft', 'armRight', 'legs', 'head', 'chest'])
export const isBloody = (blow: Blow): boolean => BLOODY.has(blow)

/** W którą stronę (od gracza) leci rzut i za którą rękę ciągnie gracz. Ciało leci zawsze od kamery na przeciwległy mur. */
const wayOf = (blow: Blow, shot: number): 1 | -1 => (blow === 'armLeft' ? -1 : blow === 'armRight' ? 1 : shot % 2 ? -1 : 1)
/** Tak daleko od środka komnaty jest mur, o który uderza ciało, w płytkach. */
const WALL = 0.33

// ---------- Ciała ----------

/** Potwór: chwieje się, a potem lata po komnacie. `tall` to jego wzrost w płytkach. */
export function battered(pose: FoeStance, { done, blow, at, gore, shot, end }: Finale, time: number, tall: number): void {
  const legless = done.includes('legs')
  const flat = done.at(-1) === 'stomp' || done.at(-1) === 'trample'
  Object.assign(pose, { ahead: 0.14, side: 0, lift: 0, turn: 0, stretch: [1, 1], jaw: 0.55 + Math.sin(time * 5) * 0.2, swipe: 0, hurt: false, solid: 1, eyesOnly: false, dead: false, dizzy: 1, flare: 0.15, rage: 0, spin: 0 })
  const low = -tall * 0.27
  if (gore !== null) {
    // Ciało puchnie, drży i pęka; potem o wszystkim decyduje `ripOf`.
    const swell = gore < BURST ? gore / BURST : 1
    Object.assign(pose, { dizzy: 0, jaw: 1, dead: gore > BURST, lift: legless ? low : 0, hurt: gore < BURST && gore % 90 < 45, stretch: [1 + swell * 0.12, 1 + swell * 0.05], side: gore < BURST ? Math.sin(gore * 0.2) * 0.012 : 0 })
    if (end !== 'burst') ended(pose, end, gore, tall, legless ? low : 0)
    return
  }
  // Ogłuszony zatacza się szeroko, raz w jedną, raz w drugą stronę.
  const reel = hopAt(time * 0.55)
  pose.turn = reel * 0.17
  pose.side = reel * 0.035
  pose.stretch = [1, 1 - Math.abs(reel) * 0.04]
  if (legless) {
    pose.lift = low
    pose.turn = reel * 0.1
  }
  if (flat) pose.turn = -1.45
  if (!blow) return
  const way = wayOf(blow, shot)
  const before = smooth(at / HIT)
  const since = at - HIT
  const after = Math.max(0, since) / 1000
  pose.hurt = since > 0 && (since < 90 || (since > 150 && since < 210))
  pose.jaw = since > 0 ? 1 : 0.7
  pose.dizzy = since > 0 ? 0 : 1 - before
  switch (blow) {
    case 'slam': {
      // Leci bokiem na mur, przykleja się do niego i osuwa na ziemię.
      const flown = before ** 2
      pose.side = way * WALL * flown
      pose.lift = Math.max(pose.lift, 0.12 * Math.sin(Math.min(1, at / HIT) * Math.PI * 0.75)) * (1 - smooth((since - 120) / 400)) + (legless ? low * 0.4 : 0)
      pose.turn = way * (-1.1 * flown + 0.5 * smooth((since - 100) / 380))
      pose.stretch = since > 0 ? [1 - 0.3 * Math.exp(-since / 110), 1 + 0.22 * Math.exp(-since / 110)] : [1, 1]
      break
    }
    case 'ceiling': {
      // Uderza głową w strop i spada jak worek.
      const roof = CEILING.chamber - tall
      const fall = smooth((since - 90) / 260)
      pose.lift = (legless ? low : 0) + roof * before ** 2 * (1 - fall ** 2)
      pose.turn = way * (0.35 * before + 1.1 * fall)
      const thud = since > 350 ? Math.exp(-(since - 350) / 120) : 0
      pose.stretch = since > 0 && since < 110 ? [1.18, 0.74] : [1 + thud * 0.2, 1 - thud * 0.25]
      break
    }
    case 'swing': {
      // Lata nad głową gracza z jednej strony na drugą i dwa razy wali o posadzkę.
      const first = before
      const second = smooth((since - 60) / 230)
      const up = smooth((since - 420) / 200)
      pose.side = way * 0.2 * (first - 2 * second + up)
      pose.lift = (legless ? low : 0) * up + 0.02 + 0.24 * (since < 0 ? Math.sin(Math.min(1, at / HIT) * Math.PI) : arc((since - 60) / 230))
      pose.turn = way * (-1.5 * first + 3 * second - 1.5 * up)
      pose.stretch = [1, 1 - 0.2 * Math.exp(-Math.abs(since) / 60) - 0.2 * Math.exp(-Math.abs(since - 290) / 60)]
      break
    }
    case 'knee': {
      const dip = since < 0 ? 0 : Math.exp(-since / 260)
      pose.lift += arc(since / 380) * 0.06
      pose.ahead = 0.14 + arc(since / 500) * 0.05
      pose.turn = way * -0.3 * dip
      pose.stretch = [1 + 0.16 * dip, 1 - 0.24 * dip]
      break
    }
    case 'kick': {
      const thrown = smooth(since / 180) * (1 - smooth((since - 330) / 260))
      pose.ahead = 0.14 + thrown * 0.24
      pose.lift += arc(since / 420) * 0.07
      pose.turn = way * thrown * -0.55
      pose.stretch = since > 0 ? [1 + 0.16 * Math.exp(-since / 120), 1 - 0.18 * Math.exp(-since / 120)] : [1, 1]
      break
    }
    case 'trample':
    case 'stomp':
      // Gracz najpierw podcina mu nogi.
      pose.turn = -1.45 * smooth(at / (HIT * 0.55))
      pose.side = -tall * 0.5 * smooth(at / (HIT * 0.55))
      pose.lift = 0.05 + arc(after / 0.2) * 0.02
      if (blow === 'trample') {
        // Trzy buty, jeden po drugim: ciało podskakuje pod każdym.
        const thud = TREADS.reduce<number>((sum, late) => sum + (since < late ? 0 : Math.exp(-(since - late) / 70)), 0)
        pose.stretch = [1 - thud * 0.22, 1 + thud * 0.1]
        pose.hurt = TREADS.some((late) => since > late && since < late + 60)
      }
      break
    default: {
      // Szarpnięcie w stronę tego, co się urywa, a potem odrzut.
      const pull = blow === 'armLeft' || blow === 'armRight' ? way : Math.sin(at * 0.09) * 0.4
      pose.side = pull * 0.05 * before * Math.exp(-after * 7) + (since < 0 ? Math.sin(at * 0.13) * 0.006 : -pull * 0.04 * smooth(after / 0.15))
      pose.turn = pull * (since < 0 ? -0.16 * before : 0.3 * Math.exp(-after * 3))
      if (blow === 'legs' && since > 0) pose.lift = low * smooth(since / 240) ** 2
    }
  }
}

/** Kolejne kroki po leżącym, w ms od pierwszego. */
const TREADS = [0, 170, 340] as const

/** Ostatnia chwila potwora, gdy nie wybucha. Rozcięte i oderwane części rozkłada dopiero `ripOf`. */
function ended(pose: FoeStance, end: Ending, gore: number, tall: number, low: number): void {
  const since = (gore - BURST) / 1000
  const before = Math.min(1, gore / BURST)
  const thud = since > 0 ? Math.exp(-since / 0.07) : 0
  pose.stretch = [1, 1]
  pose.side = 0
  pose.dead = since > 0.1
  switch (end) {
    case 'nail':
      // Wbija się plecami w mur, zostaje w nim i powoli ocieka krwią.
      pose.side = WALL * 1.16 * before ** 2
      pose.lift = low + 0.16 * smooth(before) - 0.03 * smooth(since / 1.6)
      pose.spin = 1.2 * before
      pose.turn = -0.5 * before * (1 - smooth(since / 0.3)) + Math.sin(since * 24) * 0.05 * Math.exp(-since * 3)
      pose.stretch = [1 + thud * 0.2, 1 - thud * 0.18]
      break
    case 'spike': {
      // Nadziany na strop wierzga jeszcze przez chwilę.
      const roof = CEILING.chamber - tall * 0.9
      pose.lift = mix(low, roof, before ** 2)
      pose.turn = Math.sin(since * 17) * 0.16 * Math.exp(-Math.max(0, since) * 1.6)
      pose.stretch = [1 + thud * 0.25, 1 - thud * 0.25]
      break
    }
    case 'flat':
      // Gracz ląduje na nim z wysoka i zostaje mokry placek.
      pose.lift = 0.005
      pose.turn = 0
      pose.stretch = since > 0 ? [1.75 - thud * 0.3, 0.1 + thud * 0.1] : [1 + before * 0.1, 1 - before * 0.2]
      break
    case 'ash':
      pose.stretch = [1 - 0.12 * smooth(since / 1.4), 1 - 0.35 * smooth(since / 1.5)]
      pose.solid = 1 - smooth((since - 0.15) / 1.5)
      pose.hurt = since > 0 && since < 0.12
      pose.side = Math.sin(gore * 0.09) * 0.01 * (1 - smooth(since / 1))
      pose.dead = false
      break
    case 'behead': {
      // Ciało stoi jeszcze chwilę bez głowy, klęka i wali się na bok.
      const falls = smooth((since - 0.45) / 0.4)
      pose.turn = -1.45 * falls ** 2
      pose.lift = low + 0.05 * falls
      pose.side = -tall * 0.2 * falls
      pose.dead = false
      pose.hurt = false
      break
    }
    default:
      pose.hurt = since > 0 && since < 0.05
  }
}

/** Gracz w tym samym czasie: chwyta, rzuca, kopie, skacze na głowę i rozrywa. `gap` to odległość od potwora. */
export function slaughter(act: Act, { blow, at, gore, shot, done, end }: Finale, gap: number, tall: number, armed: Wielded): void {
  const close = gap - 0.17
  act.blade = null
  if (gore !== null && end === 'flat') {
    // Wyskakuje pod sam strop, spada na potwora obunóż i schodzi z niego.
    const since = gore - BURST
    act.ahead = mix(close, gap, smooth(gore / BURST)) - 0.3 * smooth((since - 500) / 400)
    act.lift = since < 0 ? 0.42 * Math.sin(Math.min(1, gore / BURST) * Math.PI * 0.93) : 0.04 * (1 - smooth((since - 500) / 300))
    act.pose = { ...UPRIGHT, crouch: since < 0 ? 0.5 : 1 - smooth((since - 150) / 400), arms: 0.8 * (1 - smooth((since - 300) / 400)), pitch: 0.2 }
    return
  }
  if (gore !== null && CUTTING.has(end)) {
    // Jedno cięcie z całej siły, a potem zastyga z bronią przy ziemi.
    const cut = smooth((gore - BURST + 90) / 110)
    act.blade = { kind: armed, swing: cut }
    act.ahead = close * (0.35 + 0.35 * cut - 0.5 * smooth((gore - 900) / 500))
    act.twist = end === 'split' ? 0 : -0.8 + 1.5 * cut
    act.lift = end === 'split' ? 0.12 * arc(gore / (BURST + 60)) : 0
    act.pose = { ...UPRIGHT, pitch: -0.25 * (1 - cut) + 0.5 * cut * (1 - smooth((gore - 1100) / 500)), crouch: 0.6 * cut * (1 - smooth((gore - 1100) / 600)), arms: 0.3 * (1 - cut) }
    return
  }
  if (gore !== null && (end === 'nail' || end === 'spike')) {
    const thrown = smooth(gore / BURST)
    act.ahead = close * (1 - 0.6 * smooth((gore - 300) / 400))
    act.twist = end === 'nail' ? 1.3 * thrown * (1 - 0.35 * smooth((gore - 800) / 500)) : 0
    act.pose = { ...UPRIGHT, brace: 1 - thrown, crouch: end === 'spike' ? 1 - thrown : 0.3, arms: thrown * (1 - smooth((gore - 900) / 500)), head: end === 'spike' ? -0.7 * thrown : 0, pitch: 0.3 * (1 - thrown) }
    return
  }
  if (gore !== null) {
    // Cofa się o krok, a potem prostuje się nad tym, co zostało.
    act.ahead = close * (1 - 0.75 * smooth(gore / 260))
    act.pose = { ...UPRIGHT, pitch: 0.3 - 0.45 * smooth((gore - 900) / 900), arms: 0.4 * arc((gore - 120) / 700), head: -0.25 * smooth((gore - 1000) / 700), crouch: 0.3 * (1 - smooth((gore - 700) / 700)) }
    return
  }
  act.ahead = done.length ? close * 0.4 : 0.05
  act.pose = { ...UPRIGHT, pitch: 0.16, crouch: 0.15 }
  if (!blow) return
  const way = wayOf(blow, shot)
  const before = smooth(at / HIT)
  const since = at - HIT
  const after = smooth(since / 220)
  const back = smooth((since - 250) / 300)
  act.ahead = mix(done.length ? close * 0.4 : 0.05, close, smooth(at / 190))
  switch (blow) {
    case 'slam':
      act.pose = { ...UPRIGHT, brace: 1 - after, pitch: 0.35 * before, crouch: 0.5 * (1 - before), arms: 0.7 * after * (1 - back), roll: way * -0.45 * before * (1 - back) }
      act.twist = way * 1.25 * before ** 2 * (1 - back)
      break
    case 'ceiling':
      act.pose = { ...UPRIGHT, crouch: 1 - before, pitch: 0.5 * (1 - before) - 0.25 * before * (1 - back), arms: before * (1 - back), head: -0.6 * before }
      act.lift = 0.07 * arc((at - HIT * 0.5) / 420)
      break
    case 'swing': {
      // Trzyma go oburącz i młóci nim o posadzkę z lewej i z prawej.
      const over = smooth((since - 60) / 230)
      act.pose = { ...UPRIGHT, arms: since < 0 ? Math.sin((at / HIT) * Math.PI) : arc((since - 60) / 230), crouch: 0.4 * before, pitch: 0.35 * before, roll: way * 0.4 * (2 * over - before) * (1 - back) }
      act.twist = way * 1.1 * (before - 2 * over) * (1 - back)
      break
    }
    case 'knee':
      act.pose = { ...UPRIGHT, brace: before * (1 - after), pitch: 0.55 * before * (1 - after) - 0.2 * after * (1 - back), crouch: 0.35 * (1 - before), arms: 0.4 * after * (1 - back) }
      act.stride = 1.9 * before * (1 - back)
      act.lift = 0.05 * arc(at / (HIT * 1.4))
      break
    case 'trample': {
      // Podeszwa za podeszwą, z rozpędu.
      const hop = TREADS.some((late) => since >= late) ? Math.abs(Math.sin(((since % 170) / 170) * Math.PI)) * (since < 480 ? 1 : 0) : before
      act.side = tall * 0.32 * smooth(at / HIT)
      act.ahead = mix(act.ahead, gap + 0.01, before)
      act.lift = 0.03 + 0.1 * hop
      act.stride = (Math.floor(Math.max(0, since) / 170) % 2 ? -1 : 1) * 1.5 * hop
      act.pose = { ...UPRIGHT, crouch: 0.5 * (1 - hop), arms: 0.6 * hop, pitch: 0.3, head: 0.3 }
      break
    }
    case 'kick':
      act.lift = 0.11 * arc((at - 60) / 520)
      act.stride = way * 2.1 * before * (1 - back)
      act.pose = { ...UPRIGHT, pitch: -0.7 * before * (1 - back), arms: 0.5 * before * (1 - back), crouch: 0.2 }
      break
    case 'stomp': {
      // Wyskok, oba buty na czaszce i obrót pięty.
      act.side = tall * 0.32 * smooth(at / HIT)
      act.ahead = mix(act.ahead, gap + 0.01, before)
      act.lift = since < 0 ? 0.24 * Math.sin((at / HIT) ** 0.8 * Math.PI * 0.96) : 0.035 * Math.abs(Math.sin(since * 0.011)) * (1 - back) + 0.03
      act.stride = since < 0 ? 1.2 * before : 0
      act.pose = { ...UPRIGHT, crouch: since < 0 ? 0.5 * before : 0.9 * (1 - back) + 0.1, arms: 0.8 * before * (1 - after), pitch: 0.25 }
      act.twist = since > 0 ? Math.sin(since * 0.012) * 0.4 * (1 - back) : 0
      break
    }
    default: {
      // Zapiera się, szarpie i z ciałem w rękach odchyla się do tyłu.
      const side = blow === 'armLeft' || blow === 'armRight' ? way : 0
      const low = blow === 'legs' ? 0.8 : 0
      act.pose = { ...UPRIGHT, brace: before * (1 - after * 0.6), pitch: (blow === 'legs' ? 0.9 : 0.3) * before * (1 - after) - 0.45 * after * (1 - back), crouch: 0.3 * before + low * (1 - after), roll: side * 0.4 * (after - before * 0.5) * (1 - back), arms: 0.85 * after * (1 - back), head: -0.3 * after }
      act.side = side * (0.06 * before + 0.05 * after * (1 - back))
      act.twist = side * 0.5 * after * (1 - back)
      act.ahead -= 0.07 * after
      // Zanim puści, całe ciało drży z wysiłku.
      if (since < 0) act.side += Math.sin(at * 0.16) * 0.005 * before
    }
  }
}

// ---------- Rozrywanie modelu ----------

/** Dostaje środek i numer bryły, a oddaje jej ruch w jednostkach modelu; null – bryła zostaje na miejscu. */
export type Rip = (middle: Vec, part: number) => ((p: Vec) => Vec) | null

/** Przyspieszenie ziemskie, w jednostkach modelu na sekundę do kwadratu. */
const GRAVITY = 330

/** Obraca się w płaszczyźnie ciała wokół `pivot` i leci z prędkością `speed`, aż upadnie na wysokość `floor`. */
function thrown(pivot: Vec, speed: Vec, spin: number, floor: number, t: number): (p: Vec) => Vec {
  const fall = pivot[1] - floor
  const lands = (speed[1] + Math.sqrt(Math.max(0, speed[1] ** 2 + 2 * GRAVITY * fall))) / GRAVITY
  const now = Math.min(t, lands)
  const [cos, sin] = [Math.cos(spin * (now / lands)), Math.sin(spin * (now / lands))]
  const [mx, my, mz] = [speed[0] * now, speed[1] * now - (GRAVITY * now * now) / 2, speed[2] * now]
  return ([x, y, z]) => {
    const [dx, dy] = [x - pivot[0], y - pivot[1]]
    return [pivot[0] + dx * cos - dy * sin + mx, pivot[1] + dx * sin + dy * cos + my, z + mz]
  }
}

/** Co w tej chwili jest oderwane, zgniecione albo lata po komnacie. `crown` to wysokość głowy, a `half` – połowa komnaty, w jednostkach modelu. */
export function ripOf({ done, blow, at, gore, end }: Finale, crown: number, half: number): Rip | undefined {
  const torn = blow ? [...done, blow] : done
  if (torn.length === 0 && gore === null) return undefined
  /** Sekundy od urwania: wcześniejsze kawałki już leżą. */
  const since = (kind: Blow) => (kind === blow ? (at - HIT) / 1000 : torn.includes(kind) ? 9 : -9)
  const strain = (kind: Blow) => (kind === blow && at < HIT ? smooth(at / HIT) : 0)
  // Kawałki urwane przed rozpadem już leżą na ziemi, a brak nóg obniżył całe ciało.
  const floor = (legless: boolean) => 2.4 + (legless ? crown * 0.27 : 0)
  const legs = since('legs')
  const ground = floor(legs > 0)
  return ([x, y, z], part) => {
    const [u, v] = [x / crown, y / crown]
    const isHead = v > 0.76 && Math.abs(u) < 0.2
    const side = u < 0 ? -1 : 1
    // Gracz patrzy potworowi w twarz, więc jego lewa to prawa strona modelu.
    const arm = since(side > 0 ? 'armLeft' : 'armRight')
    const pull = strain(side > 0 ? 'armLeft' : 'armRight')
    const isArm = Math.abs(u) > 0.15 && v > 0.27 && !isHead
    if (isArm && arm > 0) return thrown([side * crown * 0.17, crown * 0.6, z], [side * 62, 70, 30], side * (1.57 + Math.PI * 2), ground + 1.5, arm)
    if (isArm && pull > 0) return (p) => [p[0] + side * pull * (3 + Math.sin(at * 0.11) * 1.2), p[1] + pull * 2, p[2] + pull * 2]
    if (isHead && gore !== null && gore > BURST && end === 'behead') return thrown([0, crown * 0.86, 4], [16, 235, 60], 11, ground + crown * 0.05, (gore - BURST) / 1000)
    if (v < 0.27 && legs > 0) return thrown([side * crown * 0.1, crown * 0.24, 0], [side * 60, 34, side * 26], side * 1.57, 2.4 + crown * 0.27 + 2, legs)
    if (isHead) {
      const gone = since('head')
      if (gone > 0) return thrown([0, crown * 0.86, 4], [34, 150, 44], 7.6, ground + crown * 0.06, gone)
      if (strain('head') > 0) return (p) => [p[0] + Math.sin(at * 0.14) * 0.8, p[1] + strain('head') * 4, p[2]]
      // Zdeptana czaszka: leżący ma ziemię z boku, więc pęka w poprzek.
      const crushed = since('stomp')
      if (crushed > 0) {
        const flat = Math.exp(-crushed * 26)
        return (p) => [crown * 0.07 + (p[0] - crown * 0.07) * (0.16 + 0.84 * flat), crown * 0.84 + (p[1] - crown * 0.84) * (1.7 - 0.7 * flat), p[2] * (1.5 - 0.5 * flat)]
      }
    }
    if (gore !== null && gore > BURST && end !== 'burst') return partOf(end, [x, y, z], (gore - BURST) / 1000, crown, half, ground)
    if (gore !== null && gore > BURST) {
      // Każda bryła leci w swoją stronę, obija się o mur i zostaje tam, gdzie spadła.
      const t = (gore - BURST) / 1000
      const luck = (salt: number) => hash2(part, salt) - 0.5
      const angle = Math.atan2(z + luck(1) * 30, x + luck(2) * 30)
      const speed = 50 + hash2(part, 3) * 150
      const limit = half * (0.55 + hash2(part, 4) * 0.35)
      const fly = thrown([x, y, z], [0, 40 + hash2(part, 5) * 190, 0], luck(6) * 24, ground * 0.6 + hash2(part, 7) * 1.6, t)
      const lands = Math.min(t, 1.2)
      const far = limit * (1 - Math.exp((-speed * lands) / limit))
      return (p) => {
        const [px, py, pz] = fly(p)
        return [px + Math.cos(angle) * far, py, pz + Math.sin(angle) * far]
      }
    }
    const split = since('chest')
    if (v > 0.3 && (split > 0 || strain('chest') > 0)) {
      // Klatka piersiowa otwiera się na boki jak drzwi.
      const way = Math.abs(u) < 0.02 ? (part % 2 ? 1 : -1) : side
      const open = split > 0 ? 1 - Math.exp(-split * 9) : 0
      const [cos, sin] = [Math.cos(way * open * -0.85), Math.sin(way * open * -0.85)]
      const shift = way * (strain('chest') * (1.6 + Math.sin(at * 0.13)) + open * 6)
      const pivot = crown * 0.3
      return (p) => [p[0] * cos - (p[1] - pivot) * sin + shift, pivot + p[0] * sin + (p[1] - pivot) * cos, p[2] + open * 2]
    }
    return null
  }
}

/** Gdzie ciąć model: pionowo przez środek albo poziomo w pasie. */
export const sliceOf = ({ end, gore }: Finale, crown: number): { axis: 0 | 1; at: number } | undefined => (gore === null || gore <= BURST ? undefined : end === 'split' ? { axis: 0, at: 0.01 } : end === 'sever' ? { axis: 1, at: crown * 0.47 } : undefined)

/** Ruch rozciętych połówek i oderwanych sztuk po chwili `t` (w sekundach). */
function partOf(end: Ending, [x, y]: Vec, t: number, crown: number, half: number, ground: number): ((p: Vec) => Vec) | null {
  if (end === 'split') {
    // Obie połowy stoją jeszcze przez moment, a potem otwierają się jak książka i padają na boki.
    const way = x < 0 ? -1 : 1
    const slip = way > 0 ? 0 : -4 * smooth(t / 0.16)
    const falls = Math.min(1, Math.max(0, t - 0.1) / 0.75) ** 2.2
    const turn = -way * 1.5 * falls
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const pivot = way * crown * 0.1
    const apart = way * (1.2 * smooth(t / 0.1) + crown * 0.08 * falls)
    return (p) => [pivot + (p[0] - pivot) * cos - p[1] * sin + apart, Math.max(0.6, (p[0] - pivot) * sin + p[1] * cos + slip + Math.abs(falls * 3)), p[2]]
  }
  if (end === 'sever') {
    const waist = crown * 0.47
    if (y >= waist) return t < 0.1 ? (p) => [p[0] + t * 60, p[1], p[2]] : thrown([6, waist + crown * 0.2, 0], [44, 30, 26], -1.57, ground + crown * 0.1, t - 0.1)
    // Nogi jeszcze stoją, aż uginają się pod nimi kolana.
    const falls = Math.min(1, Math.max(0, t - 0.62) / 0.5) ** 2
    const [cos, sin] = [Math.cos(falls * 1.5), Math.sin(falls * 1.5)]
    return (p) => [p[0] * cos - p[1] * sin, Math.max(0.5, p[0] * sin + p[1] * cos + falls * 4), p[2]]
  }
  if (end === 'shred') {
    // Kilka wielkich kawałów, każdy rozdarty w swoją stronę.
    const chunk = y > crown * 0.72 ? 0 : y > crown * 0.42 ? (x < 0 ? 1 : 2) : x < 0 ? 3 : 4
    const late = Math.max(0, t - chunk * 0.045)
    const [vx, vy, vz, spin] = [[8, 230, 50, 9], [-130, 120, 30, 6], [135, 105, 24, -7], [-90, 50, -40, 5], [95, 64, 40, -6]][chunk]
    const reach = (half * 0.8) / 130
    return thrown([[0, crown * 0.86, 0], [-crown * 0.1, crown * 0.56, 0], [crown * 0.1, crown * 0.56, 0], [-crown * 0.08, crown * 0.2, 0], [crown * 0.08, crown * 0.2, 0]][chunk] as unknown as Vec, [vx * Math.min(1, reach), vy, vz], spin, ground + 4, late)
  }
  return null
}

// ---------- Kamera ----------

/**
 * Ujęcie: kąt od kierunku, w którym patrzy gracz (0 – zza potwora), wysokość, odległość i wysokość celu.
 * `near` mówi, o ile kamera dojeżdża przez całe ujęcie, a `aside` – za ciałem w którą stronę się obraca.
 */
interface Shot {
  turn: number
  h: number
  far: number
  look: number
  roll: number
  focal?: number
  near?: number
  aside?: number
  /** O ile dalej od gracza niż środek walki leży to, na co patrzy kamera. */
  deep?: number
}
const IDLE: Shot = { turn: 1.75, h: 0.2, far: 0.56, look: 0.2, roll: 0, near: 0.12 }
/** Każdy cios ma własne ujęcie: raz z lewej, raz z prawej strony. */
const ANGLES: Record<Blow, Shot> = {
  slam: { turn: 1.5, h: 0.24, far: 0.54, look: 0.2, roll: 0.05 },
  ceiling: { turn: 1.2, h: 0.07, far: 0.52, look: 0.3, roll: -0.1 },
  kick: { turn: 1.62, h: 0.15, far: 0.55, look: 0.2, roll: 0.1, focal: 0.72 },
  stomp: { turn: 1.75, h: 0.08, far: 0.46, look: 0.11, roll: -0.14, focal: 0.66, deep: 0.15 },
  trample: { turn: 1.4, h: 0.09, far: 0.48, look: 0.13, roll: 0.12, focal: 0.64, deep: 0.14 },
  swing: { turn: 1.75, h: 0.3, far: 0.56, look: 0.2, roll: 0.06, focal: 0.62, deep: 0.05 },
  knee: { turn: 1.6, h: 0.17, far: 0.5, look: 0.21, roll: -0.08, focal: 0.7, deep: 0.06 },
  armLeft: { turn: 2.2, h: 0.34, far: 0.46, look: 0.25, roll: 0.08, focal: 0.76 },
  armRight: { turn: 0.85, h: 0.14, far: 0.46, look: 0.26, roll: -0.1, focal: 0.74 },
  legs: { turn: 1.4, h: 0.1, far: 0.44, look: 0.12, roll: 0.12, focal: 0.7 },
  head: { turn: 0.7, h: 0.11, far: 0.5, look: 0.34, roll: 0.07, focal: 0.8 },
  chest: { turn: 2.55, h: 0.36, far: 0.46, look: 0.24, roll: -0.05, focal: 0.82 },
}
/** Finał to dwa ujęcia: pierwsze w zwolnionym tempie, drugie po cięciu montażowym. */
const ENDS: Record<Ending, readonly [Shot, Shot]> = {
  burst: [{ turn: 1.9, h: 0.13, far: 0.56, look: 0.24, roll: -0.07, near: 0.2 }, { turn: -1.3, h: 0.62, far: 0.56, look: 0.06, roll: 0.08 }],
  split: [{ turn: 2.75, h: 0.3, far: 0.56, look: 0.22, roll: 0, near: 0.25 }, { turn: 0.45, h: 0.09, far: 0.54, look: 0.17, roll: 0.06 }],
  sever: [{ turn: 1.57, h: 0.2, far: 0.5, look: 0.2, roll: -0.12, near: 0.15, focal: 0.76 }, { turn: 2.5, h: 0.44, far: 0.56, look: 0.08, roll: 0.05 }],
  nail: [{ turn: -1.5, h: 0.14, far: 0.5, look: 0.24, roll: 0.1, aside: 0.12, near: 0.25 }, { turn: -1.15, h: 0.3, far: 0.36, look: 0.27, roll: -0.05, aside: 0.34, near: 0.3 }],
  spike: [{ turn: 1.3, h: 0.07, far: 0.5, look: 0.5, roll: -0.12 }, { turn: -2.3, h: 0.16, far: 0.42, look: 0.66, roll: 0.1, near: 0.12 }],
  flat: [{ turn: 1.6, h: 0.06, far: 0.52, look: 0.16, roll: 0.1, focal: 0.7 }, { turn: 1.25, h: 0.5, far: 0.46, look: 0.03, roll: -0.1, near: 0.2 }],
  shred: [{ turn: 2.7, h: 0.15, far: 0.5, look: 0.28, roll: 0.08, near: -0.2 }, { turn: 1.1, h: 0.5, far: 0.56, look: 0.08, roll: -0.06 }],
  behead: [{ turn: 1.1, h: 0.09, far: 0.48, look: 0.4, roll: 0.1, focal: 0.72 }, { turn: 2.6, h: 0.3, far: 0.54, look: 0.14, roll: 0, near: 0.15 }],
  ash: [{ turn: 0.6, h: 0.12, far: 0.52, look: 0.25, roll: -0.05, near: 0.3 }, { turn: 1.8, h: 0.34, far: 0.5, look: 0.12, roll: 0.05, near: 0.2 }],
}
/** Kiedy finał przeskakuje na drugie ujęcie, w ms od początku etapu. */
const RECUT = 1250
const shotOf = ({ done, blow, gore, at, shot, end }: Finale, calm: boolean): Shot => {
  if (gore !== null) return ENDS[end][shot === 0 || at > RECUT || calm ? 1 : 0]
  const move = blow ?? done.at(-1)
  if (!move) return IDLE
  const base = ANGLES[move]
  return shot % 2 ? base : { ...base, turn: -base.turn, roll: -base.roll }
}
/** Tak blisko muru kamera się nie zbliża. */
const MARGIN = 0.045

export interface Film extends Cell {
  h: number
  yaw: number
  /** O ile horyzont jest wyżej albo niżej niż środek, w ułamku wysokości obrazu. */
  tilt: number
  roll: number
  focal: number
}

/** Ujęcie filmowe: krąży powoli, a przy ciosie doskakuje i drży. `front` to kierunek, w którym gracz patrzy na potwora. */
export function filmOf(state: GameState, finale: Finale, front: number, self: Cell, time: number, calm: boolean): Film {
  const { cell } = currentPlayer(state)
  const tile = tileAt(state.tiles, cell)!
  const { blow, at, gore, kind, end } = finale
  const shot = shotOf(finale, calm)
  /** 0–1: jak długo trwa to ujęcie; kamera przez cały czas powoli dojeżdża. */
  const ride = gore !== null ? clamp01((at - (at > RECUT ? RECUT : 0)) / 1500) : clamp01(at / 900)
  const big = kind === 'zeber' ? 1.12 : 1
  const fight = { x: cell.x * 0.72 + self.x * 0.28, y: cell.y * 0.72 + self.y * 0.28 }
  // Komnata przypomina studio: gdy mur jest za blisko, kamera szuka miejsca obok.
  const { walls, doors } = geometryOf(state.tiles, tile)
  const solid = [...walls, ...doors.map(({ border }) => border)]
  const orbit = shot.turn + Math.sin(time * 0.5 + finale.shot) * (calm ? 0 : 0.07) + (gore !== null && !calm ? gore / 9000 : 0)
  const room = (turn: number): number => clearance(solid, fight.x, fight.y, Math.sin(front + turn), -Math.cos(front + turn)) - MARGIN
  const turns = [0, 0.25, -0.25, 0.5, -0.5].map((off) => orbit + off)
  const turn = turns.find((option) => room(option) >= shot.far * 0.94) ?? turns.reduce((a, b) => (room(b) > room(a) ? b : a))
  const since = blow ? at - HIT : gore !== null ? gore - BURST : -1
  const jolt = since > 0 ? Math.exp(-since / 130) * (gore !== null ? 1.5 : 1) * (calm ? 0.15 : 1) : 0
  const punch = blow && !calm ? 0.1 * smooth(at / HIT) * (1 - smooth((since - 260) / 300)) : 0
  const far = Math.min(shot.far * big, room(turn)) * (1 - punch) * (1 - (calm ? 0 : (shot.near ?? 0) * ride))
  const shake = (salt: number) => Math.sin(at * 0.07 + salt * 2.1) * 0.016 * jolt
  const x = fight.x + Math.sin(front + turn) * far
  const y = fight.y - Math.cos(front + turn) * far
  // Za lecącym w górę albo na mur ciałem obraca się też obiektyw.
  const rise = gore !== null && end === 'behead' && at < RECUT ? 0.2 * smooth(since / 200) : blow === 'ceiling' ? 0.24 * Math.sin(Math.min(1, at / (HIT + 350)) * Math.PI) : 0
  const aside = shot.aside !== undefined ? shot.aside * (gore !== null && gore < BURST ? (gore / BURST) ** 2 : 1) : blow === 'slam' ? wayOf(blow, finale.shot) * 0.17 * smooth((at - 60) / HIT) : 0
  const deep = shot.deep ?? 0
  const target = { x: fight.x + Math.cos(front) * aside + Math.sin(front) * deep, y: fight.y + Math.sin(front) * aside - Math.cos(front) * deep }
  const h = Math.min(CEILING[tile.kind] - 0.1, shot.h * big) + shake(3)
  // W chwili ciosu obiektyw gwałtownie się zbliża i powoli odjeżdża.
  const crash = blow && !calm ? 0.16 * smooth((at - HIT + 50) / 70) * (1 - smooth((since - 180) / 420)) : 0
  const focal = ((shot.focal ?? 0.66) * (1 + crash)) / (kind === 'zeber' ? 1.16 : 1)
  return {
    x: x + shake(0),
    y: y + shake(1),
    h,
    yaw: Math.atan2(target.x - x, y - target.y) + shake(2) * 2,
    tilt: 0.32 - 0.45 + (focal * (h - shot.look * big - rise)) / Math.max(0.2, far),
    roll: (calm ? 0 : shot.roll) + shake(4) * 3,
    focal,
  }
}

/** Kałuże krwi, których przybywa z każdym ciosem: miejsce względem środka komnaty i promień, w płytkach. */
export function poolsOf(finale: Finale, state: GameState): { x: number; y: number; size: number; seed: number }[] {
  const { cell } = currentPlayer(state)
  const grown = finale.gore !== null ? Math.min(1, finale.gore / 900) : 0
  const strikes = finale.done.length + (finale.blow && finale.at > HIT ? Math.min(1, (finale.at - HIT) / 300) : 0)
  const count = Math.floor(strikes * 5 + grown * 26)
  const salt = cellKey(cell).length + cell.x * 7 + cell.y * 13
  return Array.from({ length: count }, (_, i) => {
    const angle = hash2(i, salt) * Math.PI * 2
    const far = (i < 2 ? 0.05 : 0.06 + hash2(i, salt + 1) * 0.3) * (1 + (i % SIDES.length) * 0.2)
    return { x: cell.x + Math.cos(angle) * far, y: cell.y + Math.sin(angle) * far, size: (i < 2 ? 0.1 : 0.022 + hash2(i, salt + 2) * 0.05) * (1 + grown * 0.5), seed: i + salt * 31 }
  })
}

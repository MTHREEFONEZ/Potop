import { DURATION, RIDE, TURN_SPEED, WALK_SPEED } from '../game/config.ts'
import { cellKey, sameCell, tileAt } from '../game/dungeon.ts'
import type { Errand } from '../game/bot.ts'
import { bodyOf, breachesOf, canCrawl, currentPlayer, blowOf, fireNearby, flightTime, glideTime, isBotTurn, isCombat, isGhost, isIntro, isScare, lenderOf, otherIndexes, walkTime } from '../game/reducer.ts'
import type { BodyKind, Cell, Dir, GameState, HeroKind, Phase, PhaseName, Player, PlayerIndex, Tile } from '../game/types.ts'
import { aimAt, bearingOf, bearingTo, DEGREE, distance, notices, QUARTER, STAND, standingPlace, thresholdOf, turnBetween, vectorOf } from './gaze.ts'
import { clearance, geometryOf, type Torch } from './geometry.ts'
import { dazeAt, dodgeOf, dodgeSeen, fallingLids, fallSeen, hurtSeen, riseSeen, risingLids, type Glimpse } from './poses.ts'
import { nailMove } from './exorcism.ts'
import { debutKind, debutLook } from './entrance.ts'
import { FINAL_LEG, flightOf, hauntOf, postOf, routeOf, settle, steer, touchedThreshold, wallAt, type Haunt, type Route } from './walking.ts'

export const EYE = 0.27
/** Ogniskowa rzutu na ekran, w ułamku wysokości obrazu. */
export const FOCAL = 0.76

/** Kolejne chwile podnoszenia przedmiotu, w ms od początku etapu. */
export const PICKUP = { grab: 620, lifted: 1080, pocket: 1720, stowed: 1980 } as const
/** Podmuch: kiedy płomień się kładzie, a kiedy gaśnie (w ms od początku etapu). */
export const GUST = { bends: 260, dies: 1050 } as const
/** Zapalanie świecy: kiedy ręka sięga kręgu i kiedy knot chwyta ogień. */
export const RELIGHT = { reach: 620, lit: 1050 } as const
/** Uzdrowienie: dłoń sięga wody, unosi ją do ust i opada. */
export const SIP = { dip: 520, mouth: 1150, done: 1500 } as const
/** Magia światła: dłoń unosi iskrę, która rozbłyska i rozchodzi się po polach. */
export const CAST = { raised: 420, burst: 640, spread: 1080 } as const
/** Przemiana w nietoperza: kamera wychodzi z ciała, wybucha dym, znika ciało i rozkładają się skrzydła. */
export const MORPH = { out: 480, burst: 1080, gone: 1330, spread: 1250, grown: 1900 } as const
/** Papug wzbija się w powietrze: kiedy kamera wychodzi z ciała i kiedy jest już małą papużką. */
export const GLIDE = { out: 240, small: 620 } as const
/** Na cudzym ramieniu: kiedy Papug zeskakuje i znowu rośnie i kiedy wracają jego własne oczy. */
export const PERCH = { hops: 1350, lands: 1800, back: 1750, home: 2250 } as const
/** Przemiana Łowcy w bestię i z powrotem: kamera wychodzi z ciała, ciało pęka, a na końcu patrzymy już nowymi oczami. */
export const TURNING = {
  beast: { out: 480, swap: 2300, back: 3450, home: 4150 },
  human: { out: 380, swap: 1050, back: 1700, home: 2400 },
} as const
/** Róg Wernyhory: kamera wychodzi z ciała, róg idzie do ust i gra, zeberopodobny wybiega z mroku, jeździec wskakuje, a wzrok wraca już do siodła. */
export const HORN = { out: 320, lips: 850, blows: 1000, hush: 2350, comes: 1900, stops: 2900, mounts: 3050, back: 3250, home: 4000 } as const
/** Zsiadanie: kiedy jeździec jest już na ziemi i kiedy ptak rusza w mrok. */
export const DISMOUNT = { lands: 620, runs: 560 } as const
/** Zasypywanie: ptak staje dęba, kopie w strop i kamienie lecą. */
export const BURY = { rears: 350, kicks: 900 } as const
/** Kolejne uderzenia kilofa; po ostatnim widać, czy gruz ustąpił. */
/** Podpalanie potwora: kiedy spawarka celuje i kiedy bucha z niej ogień. */
export const IGNITE = { aims: 120, fires: 620, out: 1450 } as const
/** Spawanie: iskry, błysk, w którym z dwóch broni robi się jedna, i jej uniesienie. */
export const WELD = { sparks: 450, done: 2050 } as const
export const PICKS = [520, 1080, 1640] as const
/** O tyle siodło podnosi oczy. */
export const SADDLE_EYE = 0.085
/** Długość dwóch susów zeberopodobnego, w płytkach. */
export const GALLOP = 0.62
/** Rozszarpanie ofiary: kiedy spadają kolejne ciosy i kiedy ofiara pada. */
export const MAUL = { hits: [520, 980, 1440, 1900], falls: 700 } as const
/** Tyle trwa sięgnięcie kluczem do zamka skrzyni. */
export const UNLOCK_REACH = 620

/** Szybkość, z jaką głowa sama obraca się do celu: im mniej, tym wolniej. */
const TURN_RATE = 9
/** Bot obraca się najwyżej tak szybko, w radianach na sekundę, i rusza, gdy cel ma już mniej więcej przed sobą. */
const BOT_TURN = { speed: 2.7, walks: 0.7 } as const
/** Z takiej odległości bot już sięga do tego, do czego szedł. */
const NEARBY = 0.1
/** Jak daleko gracz może spojrzeć w górę i w dół, w ułamku wysokości obrazu. */
const NOD = { up: -0.26, down: 0.34 } as const
/** Długość dwóch kroków, w płytkach: po tylu kołysanie głowy zaczyna się od nowa. */
export const STRIDE = 0.36

/** Kac bestii: na którą stronę (−1 do 1) zatacza się Łowca po tylu przejściach. Dwa rytmy, więc nigdy nie idzie równo. */
export const staggerAt = (steps: number): number => Math.sin((steps / STRIDE) * 2.3) * 0.7 + Math.sin((steps / STRIDE) * 1.1 + 1) * 0.3

/** Czy Łowcę męczy kac po przemianie. */
export const isHungover = ({ beast, hangover, downed }: Player): boolean => hangover > 0 && !beast && !downed
/** Tę część czasu przejścia zajmuje dojście do samego progu; w mrok wchodzi się ostrożniej. */
const TO_THRESHOLD = { open: 0.4, dark: 0.46 } as const
/** Na tej części drogi za progiem mrok się rozstępuje. */
const EMERGE = 0.85
/** Schylenie głowy pod łukiem: o ile opadają oczy, o ile opada wzrok i jak buja ciałem. */
const DUCK = { eye: 0.06, look: 0.1, roll: 0.035 } as const
/** Bliżej siebie gracze nie stają: ten, który nie ma tury, odsuwa się na bok. */
const PERSONAL_SPACE = 0.24
/** Ci, którzy czekają, mogą stać trochę ciaśniej obok siebie. */
const QUEUE_SPACE = 0.19
/** Bliżej podejść się nie da: kto czeka, przepuszcza tego, kto gra. */
const SQUEEZE = 0.15
/** Skąd ruszają na początku gry następni gracze; pierwszy stoi na środku. */
const WAITING: readonly Cell[] = [{ x: 0, y: 0.34 }, { x: -0.24, y: -0.22 }, { x: 0.24, y: -0.22 }, { x: -0.32, y: 0.32 }, { x: 0.32, y: 0.3 }, { x: 0, y: -0.36 }, { x: -0.38, y: 0.06 }, { x: 0.38, y: 0.06 }]

/** Etapy, w których gracz może się rozglądać. */
const FREE: ReadonlySet<PhaseName> = new Set<PhaseName>(['explore', 'walk', 'scareWarning'])
/** Etapy, w których głowa nie szuka celu, tylko zostaje tam, gdzie była. */
/** Wejście bossa, w ms: oczy w mroku, skrzydła zamykają wyjścia, skok w twarz, powrót na miejsce. */
export const BOSS = { lurks: 250, shuts: 900, leaps: 2150, lands: 2290, lets: 3050, back: 3450 } as const
/** Po tylu ms od śmierci bossa wynurza się z niego skarb. */
export const HOARD_RISES = 950

const STILL: ReadonlySet<PhaseName> = new Set<PhaseName>(['explore', 'scareWarning', 'scareHit', 'scareGone', 'turnIntro', 'handover', 'title', 'plunge', 'sack', 'possess', 'world', 'rouse', 'parade', 'wake', 'fall', 'downed', 'rest', 'rise', 'prowl', 'heroes', 'glow', 'gust', 'swap', 'ritual', 'ritualCast', 'curseStrike', 'curseBite', 'batFlight', 'glide', 'perch', 'roost', 'drop', 'morph', 'loot', 'horn', 'dismount', 'crushed', 'weld', 'grimoire', 'incant', 'hex', 'hexCast', 'hexStrike'])
/** Etapy, w których gracz sam podchodzi do tego, co jest na środku płytki. */
const BUSY: ReadonlySet<PhaseName> = new Set<PhaseName>(['pickup', 'unlock', 'chestOpen', 'heal', 'foeDead', 'trophy', 'finale', 'finish', 'blow', 'gore'])

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
export const smooth = (t: number): number => {
  const c = clamp01(t)
  return c * c * (3 - 2 * c)
}
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

type Walk = Extract<Phase, { name: 'walk' }>

/** Postęp marszu 0–1. */
export const walkProgress = (phase: Walk, elapsed: number): number => smooth(elapsed / walkTime(phase))

/** Droga przez próg: do niego krótkie dojście, a za nim zwalniający krok w głąb płytki. */
function crossingProgress(phase: Walk, elapsed: number, door: number): number {
  const t = clamp01(elapsed / walkTime(phase))
  const reach = phase.placed ? TO_THRESHOLD.dark : TO_THRESHOLD.open
  if (t < reach) return door * (t / reach) ** 1.4
  const past = (t - reach) / (1 - reach)
  return door + (1 - door) * past * (1.4 - 0.4 * past)
}

/** Czołganie to trzy podciągnięcia z chwilą oddechu po każdym. */
const PULLS = 3
export function crawlProgress(elapsed: number): number {
  const t = clamp01(elapsed / DURATION.crawl) * PULLS
  return Math.min(1, (Math.floor(t) + smooth((t % 1) * 1.35)) / PULLS)
}

/** Lot nietoperza albo Papuga. */
export type Air = Extract<Phase, { name: 'batFlight' | 'glide' }>
const isAir = (phase: Phase): phase is Air => phase.name === 'batFlight' || phase.name === 'glide'

/** Ile płytek ma już za sobą nietoperz: na początku chwila na przemianę, potem lot, coraz szybszy i na końcu znów wolniejszy. */
export function flown(phase: Air, elapsed: number): number {
  const { path } = phase
  const steps = path.length - 1
  const [start, whole] = phase.name === 'glide' ? [DURATION.glideStart, glideTime(path)] : [DURATION.batMorph, flightTime(path)]
  const t = clamp01((elapsed - start) / Math.max(1, whole))
  return (t * 0.6 + smooth(t) * 0.4) * (steps + FINAL_LEG)
}

/**
 * Czyimi oczami patrzy ten, kto sam jest nietoperzem: 0 – kamera widzi go z zewnątrz, 1 – leci już w jego oczach.
 * Przemianę i pierwszą płytkę ogląda z tyłu, a potem kamera dogania nietoperza i w niego wlatuje.
 */
export function ridden(phase: Air, elapsed: number): number {
  if (elapsed < (phase.name === 'glide' ? GLIDE.out : MORPH.out)) return 1
  // Bez lotu (przemiana na samym źródle) kamera wraca pod koniec przemiany.
  if (phase.path.length < 2) return phase.name === 'glide' ? 0 : smooth((elapsed - DURATION.batMorph + 480) / 450)
  const whole = phase.path.length - 1 + FINAL_LEG
  const from = Math.min(1.3, whole * 0.4)
  const to = Math.min(2.4, whole * 0.8)
  return smooth((flown(phase, elapsed) - from) / (to - from))
}

/** To samo dla każdego etapu, w którym gracz na chwilę ogląda się z zewnątrz: 1 – patrzy własnymi oczami. */
export function insight(phase: Phase, elapsed: number): number {
  if (isAir(phase)) return ridden(phase, elapsed)
  if (phase.name === 'perch') return smooth((elapsed - PERCH.back) / (PERCH.home - PERCH.back))
  if (phase.name === 'horn') return elapsed < HORN.out ? 1 : smooth((elapsed - HORN.back) / (HORN.home - HORN.back))
  if (phase.name !== 'morph') return 1
  const { out, back, home } = TURNING[phase.into]
  return elapsed < out ? 1 : smooth((elapsed - back) / (home - back))
}

/** Które ciało widać w tej chwili: w czasie przemiany jeszcze stare, a potem już nowe. */
export function bodyAt(state: GameState, elapsed: number, player = currentPlayer(state)): BodyKind {
  const { phase } = state
  if (phase.name !== 'morph' || player !== currentPlayer(state)) return bodyOf(player)
  const done = elapsed >= TURNING[phase.into].swap
  return (phase.into === 'beast') === done ? 'bestia' : 'lowca'
}

/** Postęp wstawania z ziemi (0–1) w etapach, w których ktoś się podnosi; w pozostałych null. */
export function risingAt(phase: Phase, elapsed: number): number | null {
  if (phase.name === 'rise') return clamp01(elapsed / DURATION.rise)
  if (phase.name === 'wake') return clamp01((elapsed - DURATION.wake + DURATION.rise) / DURATION.rise)
  if (phase.name === 'heal' && phase.rising) return clamp01((elapsed - SIP.mouth) / (DURATION.healRising - SIP.mouth))
  return null
}

/** Jak mocno rzuca graczem cios: tyle samo widać z zewnątrz i z jego oczu. */
export const forceOf = (face: number): number => Math.min(1.2, 0.6 + face * 0.15)

/** Skąd i dokąd gracz właśnie idzie albo leci; gdy stoi, oba pola są takie same. */
export function journeyOf(state: GameState, elapsed: number): { from: Cell; to: Cell; heading: Dir } {
  const { phase } = state
  if (isAir(phase)) {
    const last = phase.path.length - 1
    const at = Math.floor(flown(phase, elapsed))
    return { from: phase.path[Math.min(at, last)], to: phase.path[Math.min(at + 1, last)], heading: currentPlayer(state).heading }
  }
  if (phase.name === 'walk' || phase.name === 'crawl') return { from: phase.from, to: phase.to, heading: phase.dir }
  if (phase.name === 'retreat' || phase.name === 'pounce') return { from: phase.path[phase.step], to: phase.path[phase.step + 1], heading: phase.dir }
  const { cell, heading } = currentPlayer(state)
  return { from: cell, to: cell, heading }
}

/** Walka z potworem, a nie uniki przed zjawą. */
export const isDuel = (phase: Phase): boolean => isCombat(phase) && !('by' in phase && isScare(phase.by))

/** Miejsca na ekranie, w ułamkach jego boków: gracz, którego oglądamy, i jego przeciwnik. */
export interface Marks {
  player: Cell
  foe: Cell
}

/** Gdzie na swojej płytce stoi gracz i jak patrzy. */
export interface Pose extends Cell {
  cell: string
  yaw: number
  nod: number
}

/**
 * Oczy aktywnego gracza. Po płytce gracz chodzi, gdzie chce, i swobodnie się rozgląda.
 * Przez próg, w walce i przy pracy rąk prowadzi go gra. Kamera pamięta też, gdzie stoją pozostali gracze.
 */
export class Camera {
  x = 0
  y = 0
  yaw = 0
  eye = EYE
  roll = 0
  /** Chwilowy skręt głowy poza `yaw`: przy uniku i po ciosie. */
  twist = 0
  /** Zbliżenie obiektywu: 1 – zwykłe. Rośnie, gdy potwór ryczy graczowi w twarz. */
  zoom = 1
  /** Rozmyty wzrok (0–1) i powieki: 1 – otwarte, poniżej 0 – zamknięte. */
  blur = 0
  lids = 1
  /** Ruch ciała w tej chwili; null, gdy gracz zwyczajnie stoi albo idzie. */
  seen: Glimpse | null = null
  /** Ile ms temu dosięgła tego gracza śmierć rzucona w cudzej turze. */
  struck: number | null = null
  /** Czy system prosi o mniej ruchu: bez kręcenia obrazem i bez mrugania. */
  calm = false
  /** Zegar gry w sekundach, zatrzymywany w pauzie: dźwięki nawiedzonego lochu idą równo z obrazem. */
  clock = 0
  /** 0–1: jak wysoko trzeba zadrzeć głowę, żeby widzieć Zebera na ścianie albo suficie. */
  awe = 0
  /** Pochylenie głowy w dół, w ułamku wysokości obrazu. */
  tilt = 0
  /** Ta część pochylenia, o której nie decyduje gracz: zerknięcie na przedmiot, kieszeń albo potwora. */
  glance = 0
  /** Faza kroków – kołysze dłonią ze świecą. */
  stride = 0
  /** 0–1: na ile gracz siedzi już w siodle. */
  saddle = 0
  /** Od −1 do 1: jak mocno i w którą stronę kac zatacza graczem. */
  tipsy = 0
  /** Przejście albo ściana, na którą gracz patrzy. */
  aim: Dir = 0
  /** Czy gracz widzi już skradającą się zjawę. */
  spotted = false
  /** Próg, na który gracz właśnie wchodzi. Gdy reguły gry się o nim dowiedzą, woła się `crossed`. */
  crossing: Dir | null = null
  /** Wejście w mrok nowej płytki: od 0 do 1 ciemność zamyka się aż po próg, od 1 do 2 rozstępuje się za nim. */
  passage = 0
  /** Czy w tym marszu gracz minął już próg. */
  passed = false
  /** Szybkość obracania głowy myszą i klawiszami; 1 to domyślna. */
  mouseSpeed = 1
  keySpeed = 1
  /** Kąt, pod którym gracz widzi środek płytki; tam stoi potwór. */
  front = 0
  /** Gracze, którzy nie mają tury. */
  others: readonly { index: PlayerIndex; pose: Pose }[] = []
  /** Ten z nich, z którym ma teraz do czynienia grający: ofiara bestii, użyczający ognia albo ktoś z tej samej płytki. */
  companion: Pose = NOBODY
  /** Gracz, który ma turę: gdzie naprawdę stoi, bez kołysania głowy. */
  self: Pose = { cell: '', x: 0, y: 0, yaw: 0, nod: 0 }

  /** Dokąd idzie bot i czy już tam jest. */
  private errand: Errand | null = null
  arrived = true

  /** Gdzie widać walczących w podglądzie cudzej tury; null, gdy patrzymy oczami gracza. */
  marks: Marks | null = null

  /** Pochylenie, o którym decyduje gracz. */
  private nod = 0
  /** Przechylenie głowy na bok, gdy gracz zagląda do kieszeni. */
  private lean = 0
  private free = false
  /** Trzymany klawisz marszu, wygładzona szybkość i droga przebyta od początku gry. */
  private walking = 0
  private pace = 0
  steps = 0
  /** Czy następne dotknięcie progu się liczy; po odmowie trzeba się cofnąć albo puścić klawisz. */
  private armed = true
  /** Droga na sąsiednią płytkę i miejsce, w którym się kończy. */
  private route: Route | null = null
  /** Lot nietoperza. */
  private flight: ((t: number) => Cell) | null = null
  /** Przechył w locie: dodatni w prawo. */
  bank = 0
  /** Droga ducha przez mur. */
  private haunt: Haunt | null = null
  private landing: { index: PlayerIndex; pose: Pose } | null = null
  /** Skąd gracz ruszył w tym etapie. */
  private start: Cell = { x: 0, y: 0 }
  /** Schylenie pod łukiem: 0 – gracz idzie prosto, 1 – jest w samym progu. */
  private duck = 0
  /** Trzymany klawisz obrotu i wygładzona szybkość, jaką daje (w radianach na sekundę). */
  private turning = 0
  private spin = 0
  /** Dokąd głowa sama się obraca; null, gdy już tam patrzy. */
  private goal: number | null = null
  /** O ile w tym marszu gracz sam odwrócił wzrok od drogi. */
  private aside = 0
  private phaseId = -1
  private owner = -1
  private readonly poses: Pose[] = []

  /** Ustawienia gracza: ile razy szybciej niż domyślnie obracają głowę mysz i klawisze. */
  tune(mouse: number, keys: number): void {
    this.mouseSpeed = mouse
    this.keySpeed = keys
  }

  /** Trzymany klawisz marszu: 1 do przodu, −1 do tyłu, 0 – żaden. */
  walk(way: -1 | 0 | 1): void {
    this.walking = way
  }

  /** Bot rusza w swojej sprawie; null – stoi w miejscu. */
  send(errand: Errand | null): void {
    this.errand = errand
    this.arrived = errand === null
  }

  /** Reguły gry wiedzą już o progu; ten sam nie zgłosi się drugi raz bez cofnięcia się. */
  crossed(): void {
    this.crossing = null
    this.armed = false
  }

  /** Trzymany klawisz obrotu: −1 w lewo, 1 w prawo, 0 – żaden. */
  turn(way: -1 | 0 | 1): void {
    this.turning = way
  }

  /** Ruch myszy: obrót głowy w prawo i w dół, w radianach. */
  look(right: number, down: number): void {
    if (!this.free) return
    this.rotate(right)
    this.nod = Math.max(NOD.up, Math.min(NOD.down, this.nod + down * FOCAL))
  }

  /** Te oczy przejmują widok gracza `index`, który w cudzej turze stoi i czeka; `main` prowadzi grę. */
  borrow(main: Camera, index: PlayerIndex, fresh: boolean): void {
    const other = index === 0 ? 1 : 0
    const theirs = main.poses[index]
    const mine = this.poses[index]
    if (fresh || mine?.cell !== theirs.cell) {
      this.poses[index] = { ...theirs }
      this.owner = -1
    } else {
      // Kto gra, może go odepchnąć, ale głową kręci sam.
      mine.x = theirs.x
      mine.y = theirs.y
    }
    this.poses[other] = { ...main.poses[other] }
  }

  /** Oddaje spojrzenie: postać zostaje zwrócona tam, gdzie patrzył jej gracz. */
  giveBack(main: Camera, index: PlayerIndex): void {
    main.poses[index].yaw = this.yaw
    main.poses[index].nod = this.nod
  }

  /** Miejsce o tyle płytek za lecącym nietoperzem; null, gdy nikt nie leci albo dopiero się wzbił. */
  trail(state: GameState, elapsed: number, behind: number): Cell | null {
    const { phase } = state
    if (!this.flight || !isAir(phase)) return null
    const at = flown(phase, elapsed) - behind
    return at > 0 ? this.flight(at) : null
  }

  private rotate(angle: number): void {
    this.yaw += angle
    this.aside += angle
    if (this.goal !== null) this.goal += angle
  }

  update(state: GameState, elapsed: number, dt: number, time: number): void {
    const player = currentPlayer(state)
    const { phase, tiles } = state
    const { from, to, heading } = journeyOf(state, elapsed)
    const tile = tileAt(tiles, from)!
    const moving = !sameCell(from, to)

    const fresh = this.phaseId !== state.phaseId
    if (fresh && this.landing) {
      // Droga kończy się tam, dokąd prowadziła, nawet gdy przeglądarka zgubiła po drodze klatki.
      this.poses[this.landing.index] = { ...this.landing.pose, yaw: this.yaw, nod: this.nod }
      this.landing = null
    }
    // Nowa tura: gracz stoi i patrzy tak, jak skończył. Po wyjściu z teleportu – przed siebie.
    const before = this.poses[state.current]
    const pose = this.poseOf(state, state.current)
    /** Kamera przeskakuje do innych oczu, więc wzrok nie dostraja się powoli. */
    const cut = this.owner !== state.current
    if (this.owner !== state.current || pose !== before) {
      this.yaw = pose.yaw
      this.nod = pose.nod
      this.owner = state.current
      this.goal = null
      this.spin = 0
      this.pace = 0
    }
    if (fresh) {
      this.phaseId = state.phaseId
      this.aside = 0
      this.start = { x: pose.x, y: pose.y }
      this.route = null
      this.haunt = null
      this.flight = null
      this.passed = false
      if (isAir(phase)) {
        if (phase.path.length > 1) {
          const [before, last] = phase.path.slice(-2)
          const end = { x: last.x - (last.x - before.x) * STAND, y: last.y - (last.y - before.y) * STAND }
          this.flight = flightOf(phase.path, this.start, end)
          this.landing = { index: state.current, pose: { cell: cellKey(last), ...end, yaw: 0, nod: 0 } }
        }
      } else if (moving) {
        if (phase.name === 'walk' && phase.breach) this.haunt = hauntOf(tiles, tile, heading, tileAt(tiles, to)!, STAND)
        const end = this.haunt?.end ?? standingPlace(to, heading, phase.name === 'crawl' ? LYING_STAND : undefined)
        if (!this.haunt) this.route = routeOf(tile, this.start, heading, end)
        this.landing = { index: state.current, pose: { cell: cellKey(to), ...end, yaw: 0, nod: 0 } }
      }
    }

    this.self = pose
    this.free = FREE.has(phase.name) || canCrawl(state)
    const piloted = phase.name === 'explore' && isBotTurn(state)
    const course = piloted ? this.pilot(state, tile, pose) : null
    this.move(state, tile, pose, elapsed, dt)
    this.makeRoom(state, tileAt(tiles, to)!, this.landing?.pose ?? pose, dt)
    const place: Cell = pose
    this.front = distance(pose, tile) > 0.04 ? bearingTo(pose, tile) : this.yaw
    const speed = this.free ? this.turning * TURN_SPEED * this.keySpeed * DEGREE : 0
    this.spin += (speed - this.spin) * (1 - Math.exp(-dt * 16))
    if (this.free && Math.abs(this.spin) > 0.01) this.rotate(this.spin * dt)
    if (!STILL.has(phase.name)) this.goal = this.goalOf(state, elapsed, place)
    // Bot nie ma myszy: sam obraca się tam, dokąd zaraz pójdzie.
    else if (this.free && isBotTurn(state)) this.goal = course ?? bearingOf(tile, pose, player.dir)
    if (this.flight && isAir(phase)) this.steerFlight(phase, elapsed, place, dt)
    else this.bank *= Math.exp(-dt * 6)
    if (this.goal !== null) {
      const left = turnBetween(this.yaw, this.goal)
      const turn = left * (1 - Math.exp(-dt * TURN_RATE))
      const most = piloted ? BOT_TURN.speed * dt : Infinity
      this.yaw += Math.max(-most, Math.min(most, turn))
      if (Math.abs(left) < 0.004 && STILL.has(phase.name)) this.goal = null
    }
    if (!this.free) this.nod *= Math.exp(-dt * 5)
    pose.yaw = this.yaw
    pose.nod = this.nod
    if (phase.name !== 'walk' && this.free) this.aim = aimAt(tile, pose, this.yaw, player.dir, breachesOf(state))
    this.spotted = phase.name === 'scareWarning' && notices(this.yaw, phase.from)

    // W walce patrzymy niżej, żeby panel nie zasłaniał szczura; wysokim potworom patrzymy w oczy.
    const foe = isCombat(phase) ? tileAt(state.tiles, player.cell)?.monster : null
    let look = isCombat(phase) ? (foe?.kind === 'zeber' ? -0.075 : foe && foe.kind !== 'rat' ? 0.045 : 0.11) : phase.name === 'unlock' ? 0.09 : 0
    let lean = 0
    // Na starcie ogień jest w kręgu na podłodze, a w komnatach – w pochodniach na murach.
    const fire = fireNearby(state)
    const start = fire === 'circle'
    if (phase.name === 'relight' && elapsed < RELIGHT.lit + 250) look = start ? 0.27 : fire === 'torches' ? -0.27 : 0
    if (phase.name === 'heal' && !player.downed) look = elapsed < SIP.mouth ? (start ? 0.27 : 0.1) : -0.02
    if (phase.name === 'maul') look = 0.05 + 0.2 * smooth((elapsed - MAUL.falls) / 700)
    if (phase.name === 'loot') look = 0.2
    look -= this.awe * 0.3
    // Papug celuje w nogę, a strzelając, wciąż na nią patrzy.
    if (phase.name === 'aim' || phase.name === 'shot') look += 0.07
    if (phase.name === 'pickup') {
      if (elapsed < PICKUP.grab) look = 0.24
      else if (elapsed < PICKUP.lifted) look = 0.08
      else if (elapsed < PICKUP.stowed + 120) {
        look = 0.36
        lean = -0.08
      }
    }
    this.glance += (look - this.glance) * (1 - Math.exp(-dt * 6.5))
    this.tilt = this.glance + this.nod
    this.lean += (lean - this.lean) * (1 - Math.exp(-dt * 5))

    const lying = LYING[player.hero]
    let { x, y } = place
    let bob = 0
    let sway = 0
    let roll = 0
    // Na czterech łapach patrzy się niżej.
    const mounted = player.riding || (phase.name === 'horn' && elapsed > HORN.mounts)
    this.saddle = cut ? Number(mounted) : this.saddle + (Number(mounted) - this.saddle) * (1 - Math.exp(-dt * 7))
    let eye = (bodyAt(state, elapsed) === 'bestia' ? EYE - 0.03 : EYE) + this.saddle * SADDLE_EYE
    /** Wychylenie do przodu i nagłe ugięcie kolan w walce. */
    let lunge = 0
    let drop = 0
    let seen: Glimpse | null = null
    let lids = 1
    this.stride = 0
    this.tipsy = 0
    let turned = 0
    let zoom = 1

    const stepping = (t: number, stagger: number) => {
      this.stride = Math.sin(t * Math.PI * 2) * Math.min(1, stagger)
      bob = -Math.abs(this.stride) * 0.014 * stagger
      sway = this.stride * 0.008 * stagger
      roll = this.stride * 0.012 * stagger
      if (player.hero === 'lowca' && bodyAt(state, elapsed) !== 'bestia') {
        // Kuleje: na sztywnej nodze całe ciało opada i kładzie się na laskę.
        const lame = Math.max(0, this.stride) ** 0.7
        bob -= lame * 0.017
        roll -= lame * 0.034
        sway -= lame * 0.012
      }
    }

    if (isIntro(phase)) this.yaw = heading * QUARTER + Math.sin(time * 0.35) * 0.1
    switch (phase.name) {
      case 'explore':
      case 'walk':
        if (isGhost(player)) {
          // Duch nie stawia kroków: płynie i lekko się unosi.
          bob = 0.012 + Math.sin(time * 1.7) * 0.007
          roll = Math.sin(time * 1.1) * 0.006
          this.tilt += this.duck * DUCK.look
          break
        }
        if (player.riding) {
          // Ptak niesie długimi susami: całe siodło idzie w górę i w dół.
          const going = Math.min(1, Math.abs(this.pace) / WALK_SPEED.ahead)
          this.stride = Math.sin((this.steps / GALLOP) * Math.PI * 2) * going
          bob = -Math.abs(this.stride) * 0.022
          roll = this.stride * 0.016
          this.tilt += this.duck * DUCK.look
          drop = this.duck * DUCK.eye * 0.6
          break
        }
        stepping(this.steps / STRIDE, Math.min(1, Math.abs(this.pace) / (WALK_SPEED.ahead * 0.6)))
        if (phase.name === 'walk') {
          // Schyla się pod łukiem, a za nim stawia ciężki krok i się prostuje.
          const t = elapsed / walkTime(phase)
          drop = this.duck * DUCK.eye + Math.sin(clamp01((t - 0.62) / 0.3) * Math.PI) * 0.022
          this.tilt += this.duck * DUCK.look
          roll += Math.sin(clamp01(t) * Math.PI * 2) * DUCK.roll
        }
        if (isHungover(player)) {
          // W marszu zatacza go od ściany do ściany, a gdy stoi, tylko lekko nim kołysze.
          const going = phase.name === 'walk' ? 1 : Math.min(1, Math.abs(this.pace) / (WALK_SPEED.ahead * 0.6))
          this.tipsy = (staggerAt(this.steps) * going + Math.sin(time * 1.3) * 0.2 * (1 - going)) * (this.calm ? 0.25 : 1)
          roll += this.tipsy * 0.14
          sway += this.tipsy * 0.07
          bob -= Math.abs(this.tipsy) * 0.02
          this.tilt += Math.sin(time * 0.9) * 0.012
        }
        break
      case 'pounce': {
        // Bestia biegnie na czterech łapach: ciężki skok na każdą płytkę.
        const t = clamp01(elapsed / DURATION.pounceStep)
        this.stride = Math.sin(t * Math.PI * 2)
        bob = -0.055 + Math.sin(t * Math.PI) * 0.045
        roll = this.stride * 0.035 * (phase.step % 2 ? 1 : -1)
        this.tilt += 0.05 - Math.sin(t * Math.PI) * 0.05
        break
      }
      case 'bury': {
        // Ptak staje dęba, a potem cały loch dudni od spadających kamieni.
        const rear = smooth((elapsed - BURY.rears) / 350) * (1 - smooth((elapsed - BURY.kicks) / 260))
        const quake = elapsed < BURY.kicks ? 0 : Math.exp(-(elapsed - BURY.kicks) / 520) * (this.calm ? 0.15 : 1)
        bob = rear * 0.05
        this.tilt -= rear * 0.06
        roll = Math.sin(elapsed * 0.06) * 0.04 * quake
        sway = Math.sin(elapsed * 0.071) * 0.014 * quake
        break
      }
      case 'dig': {
        // Przy każdym uderzeniu ciało idzie za kilofem.
        const last = PICKS.findLast((at) => elapsed >= at)
        const jolt = last === undefined ? 0 : Math.exp(-(elapsed - last) / 120) * (this.calm ? 0.2 : 1)
        this.tilt += 0.07
        lunge = 0.025 * jolt
        roll = 0.045 * jolt
        drop = 0.012 * jolt
        break
      }
      case 'crushed': {
        const quake = Math.exp(-elapsed / 400) * (this.calm ? 0.15 : 1)
        roll = Math.sin(elapsed * 0.06) * 0.025 * quake
        break
      }
      case 'nail': {
        // Każde uderzenie w gwóźdź wstrząsa całym ciałem, a potem świat kołysze się do tyłu.
        const { raised, since, rewind } = nailMove(phase, elapsed)
        const jolt = since >= 0 ? Math.exp(-since / 170) * (phase.through ? 1.5 : 0.8) : 0
        this.tilt += raised * 0.03 + jolt * 0.05
        roll = Math.sin(elapsed * 0.055) * 0.04 * jolt + (rewind > 0 ? -Math.sin(rewind * Math.PI) * 0.09 : 0)
        lunge = -0.03 * jolt
        sway = Math.sin(elapsed * 0.05) * 0.006 * raised
        break
      }
      case 'morph': {
        const shake = smooth(elapsed / 500)
        roll = Math.sin(elapsed * 0.04) * 0.03 * shake * (elapsed < TURNING[phase.into].back ? 1 : 0)
        sway = Math.sin(elapsed * 0.053) * 0.008 * shake * (elapsed < TURNING[phase.into].back ? 1 : 0)
        break
      }
      case 'maul': {
        const last = MAUL.hits.findLast((at) => elapsed >= at)
        const jolt = last === undefined ? 0 : Math.exp(-(elapsed - last) / 130)
        lunge = 0.05 * smooth(elapsed / 420) * (1 - smooth((elapsed - 2300) / 500)) + jolt * 0.03
        roll = jolt * 0.07 * (MAUL.hits.indexOf(last as (typeof MAUL.hits)[number]) % 2 ? 1 : -1)
        drop = 0.07 * smooth((elapsed - MAUL.falls) / 900)
        break
      }
      case 'retreat':
        stepping(elapsed / DURATION.retreatStep, 3)
        eye -= 0.05
        break
      case 'event': {
        const debut = debutKind(phase, tileAt(tiles, player.cell)?.monster?.kind)
        if (debut) {
          // Pierwsze spotkanie: głowa idzie za potworem, a jego ryk i upadek nią trzęsą.
          const view = debutLook(debut, elapsed)
          const shake = view.shake * (this.calm ? 0.12 : 1)
          turned = view.yaw
          zoom = this.calm ? 1 + (view.zoom - 1) * 0.3 : view.zoom
          this.tilt += view.tilt
          lunge = -0.05 * view.back
          sway = Math.sin(elapsed * 0.061) * 0.014 * shake
          roll = view.roll + Math.sin(elapsed * 0.047) * 0.05 * shake
          this.tilt += Math.sin(elapsed * 0.083) * 0.02 * shake
          drop = 0.02 * shake
          break
        }
        if (!phase.boss) break
        // Boss skacze prosto w twarz: gracz odskakuje, a głowa trzęsie mu się, dopóki potwór przy niej skrzeczy.
        const since = elapsed - BOSS.leaps
        const shock = since < 0 ? 0 : smooth(since / 90) * (1 - smooth((elapsed - BOSS.lets) / 500)) * (this.calm ? 0.15 : 1)
        lunge = -0.05 * smooth(since / 160) * (1 - smooth((elapsed - BOSS.lets) / 600))
        sway = Math.sin(elapsed * 0.061) * 0.014 * shock
        roll = Math.sin(elapsed * 0.047) * 0.05 * shock
        drop = 0.02 * shock
        break
      }
      case 'trip': {
        // Broda pod butem: głowa leci w dół, ziemia podjeżdża do oczu, a potem wszystko się chwieje.
        const falls = smooth(elapsed / 380)
        const rises = smooth((elapsed - 820) / 600)
        const low = falls * (1 - rises)
        drop = 0.14 * low
        lunge = 0.05 * low
        this.tilt += (this.calm ? 0.12 : 0.42) * low
        roll = (this.calm ? 0.3 : 1) * (Math.sin(elapsed * 0.011) * 0.16 * low + Math.sin(elapsed * 0.06) * 0.05 * Math.exp(-Math.max(0, elapsed - 380) / 180) * falls)
        break
      }
      case 'dodgeResult':
        if (phase.outcome === 'dodged') {
          const { kind, way } = dodgeOf(bodyOf(player), phase.attack)
          seen = dodgeSeen(kind, way, clamp01(elapsed / DURATION.dodgeResult), this.calm)
        } else seen = hurtSeen(elapsed, 0.45, phase.attack % 2 ? 1 : -1)
        break
      case 'playerStrike': {
        // Wykrok razem z cięciem.
        const t = clamp01(elapsed / DURATION.playerStrike)
        lunge = smooth((t - 0.4) / 0.6) * 0.045 - smooth(t / 0.4) * 0.015
        roll = (smooth((t - 0.4) / 0.6) * 0.035 - Math.sin(clamp01(t / 0.6) * Math.PI) * 0.02) * -1
        break
      }
      case 'playerHit': {
        const force = 0.5 + Math.min(9, blowOf(state, phase)) / 6
        lunge = 0.03 * (1 - smooth(elapsed / 420))
        roll = -0.035 * (1 - smooth(elapsed / 380)) + Math.sin(elapsed * 0.08) * 0.012 * force * Math.max(0, 1 - elapsed / 260)
        break
      }
      case 'spellHit': {
        const shake = Math.max(0, 1 - elapsed / 420)
        sway = Math.sin(elapsed * 0.06) * 0.008 * shake
        roll = Math.sin(elapsed * 0.045) * 0.016 * shake
        break
      }
      case 'shot': {
        // Odrzut szarpie głową w górę.
        const since = elapsed - 130
        const kick = since < 0 ? 0 : Math.exp(-since / 150)
        lunge = -0.03 * kick
        roll = 0.03 * kick
        this.tilt -= 0.035 * kick
        break
      }
      case 'scout':
        // Podskakuje w progu, machając skrzydłami.
        bob = Math.abs(Math.sin(elapsed * 0.012)) * 0.02 * smooth(elapsed / 250) * (1 - smooth((elapsed - DURATION.scout + 350) / 300))
        roll = Math.sin(elapsed * 0.012) * 0.02
        break
      case 'glide':
        eye = EYE + 0.06 * smooth(elapsed / DURATION.glideStart) + Math.sin(time * 9) * 0.008
        roll = this.bank * 0.4
        break
      case 'foeStrike':
        // Odruchowe cofnięcie się przed ciosem.
        lunge = -0.035 * smooth((elapsed / DURATION.foeStrike - 0.35) / 0.65)
        if (phase.face === 0) sway = -0.07 * smooth((elapsed / DURATION.foeStrike - 0.6) / 0.4)
        break
      case 'foeHit':
        if (phase.face > 0) {
          // Cios odrzuca głowę, potem zgina gracza wpół.
          const shake = Math.max(0, 1 - elapsed / 520) * (0.7 + phase.face * 0.5)
          seen = hurtSeen(elapsed, forceOf(phase.face), phase.face % 2 ? 1 : -1)
          lunge = -0.035 * (1 - smooth(elapsed / 500))
          sway = Math.sin(elapsed * 0.062) * 0.012 * shake
          roll = Math.sin(elapsed * 0.047) * 0.022 * shake
        } else {
          const back = 1 - smooth((elapsed - 260) / 500)
          lunge = -0.035 * back
          sway = -0.07 * back
          roll = -0.05 * Math.sin(clamp01(elapsed / 700) * Math.PI)
          drop = 0.05 * Math.sin(clamp01(elapsed / 700) * Math.PI)
        }
        break
      case 'gust': {
        // Wiatr popycha gracza i szarpie głową.
        const force = Math.sin(clamp01(elapsed / DURATION.gust) * Math.PI)
        sway = (0.035 + Math.sin(elapsed * 0.013) * 0.012) * force
        roll = (-0.045 + Math.sin(elapsed * 0.017) * 0.015) * force
        break
      }
      case 'scareWarning': {
        // Gracz drży coraz mocniej, im bliżej jest to, co się skrada.
        const nerves = clamp01(elapsed / phase.ms)
        sway = Math.sin(elapsed * 0.041) * 0.004 * nerves
        roll = Math.sin(elapsed * 0.029) * 0.01 * nerves
        break
      }
      case 'scareLeap': {
        const jump = Math.max(0, 1 - Math.abs(elapsed - DURATION.scareLeap * 0.62) / 260)
        lunge = -0.05 * smooth((elapsed - DURATION.scareLeap * 0.42) / 160)
        roll = Math.sin(elapsed * 0.06) * 0.05 * jump
        drop = jump * 0.02
        break
      }
      case 'scareHit': {
        const shake = Math.max(0, 1 - elapsed / 900)
        seen = hurtSeen(elapsed, 1, -1)
        sway = Math.sin(elapsed * 0.05) * 0.02 * shake
        roll = Math.sin(elapsed * 0.037) * 0.04 * shake
        break
      }
      case 'fall': {
        const t = clamp01(elapsed / DURATION.fall)
        seen = fallSeen(t)
        lids = fallingLids(t)
        break
      }
      case 'batFlight': {
        // Oczy unoszą się razem z nietoperzem i kładą w zakręty.
        eye = EYE + 0.05 * smooth(elapsed / DURATION.batMorph) + Math.sin(time * 5) * 0.008
        roll = this.bank * 0.4
        break
      }
      case 'batLand':
        eye = EYE + 0.05 * (1 - smooth((elapsed - 250) / 500))
        roll = this.bank * 0.4
        break
      case 'curseBite': {
        const shake = Math.max(0, 1 - elapsed / 800)
        sway = Math.sin(elapsed * 0.05) * 0.016 * shake
        roll = Math.sin(elapsed * 0.034) * 0.045 * shake
        seen = hurtSeen(elapsed, 0.8, 1)
        break
      }
      case 'crawl': {
        // Raz jedna, raz druga ręka podciąga ciało do przodu.
        const pull = (elapsed / DURATION.crawl) * PULLS * Math.PI
        eye = lying.eye + Math.abs(Math.sin(pull)) * 0.022
        roll = lying.roll + Math.sin(pull) * 0.11
        sway = Math.sin(pull) * 0.012
        break
      }
    }
    if (this.struck !== null) {
      const t = clamp01((this.struck - 300) / DURATION.fall)
      seen = player.downed ? fallSeen(t) : hurtSeen(this.struck - 300, 1, 1)
      if (player.downed) lids = fallingLids(t)
    }
    // Leży, mruga, a potem powoli staje na nogi. W lochu po wyborze postaci powieki rysuje `rite.ts`.
    const rising = risingAt(phase, elapsed)
    if (rising !== null) {
      seen = riseSeen(rising)
      if (phase.name === 'rise') lids = this.calm ? 1 : risingLids(rising)
    }
    let blur = 0
    if (player.downed && !(seen && (rising ?? 1) > 0)) {
      if (phase.name !== 'crawl') {
        eye = lying.eye + Math.sin(time * 1.6) * 0.004
        roll = lying.roll + Math.sin(time * 0.8) * 0.015
      }
      seen = null
      const daze = this.calm ? { blur: 0.6, lids: 0.8 } : dazeAt(time)
      // Kto jeszcze się czołga, musi widzieć dokąd.
      blur = daze.blur * (this.free || phase.name === 'crawl' ? 0.5 : 1)
      lids = daze.lids
    } else if (seen) {
      // Dopiero pod sam koniec upadku głowa opada tak, jak się leży.
      const laid = seen.up < 0.42 && (player.downed || rising !== null) ? smooth((0.42 - seen.up) / 0.42) : 0
      eye = mix(player.downed || rising !== null ? lying.eye : LOW, EYE, seen.up)
      roll += seen.roll + lying.roll * laid
      this.tilt += seen.tilt
      lunge += seen.ahead
      sway += seen.side
      blur = seen.blur
    }
    this.seen = seen
    this.twist = (seen?.twist ?? 0) + turned
    this.zoom = zoom
    this.blur += (blur - this.blur) * (cut ? 1 : 1 - Math.exp(-dt * 14))
    this.lids += (lids - this.lids) * (cut ? 1 : 1 - Math.exp(-dt * 18))

    const fx = Math.sin(this.yaw)
    const fy = -Math.cos(this.yaw)
    // Żaden ruch głowy nie może wejść w mur ani w ciemność nieodkrytego przejścia.
    const { walls, doors } = geometryOf(tiles, tile)
    const solid = [...walls, ...doors.map(({ border }) => border)]
    const push = (dx: number, dy: number, amount: number) => {
      const way = Math.sign(amount)
      const room = moving ? Infinity : clearance(solid, x, y, dx * way, dy * way) - 0.025
      const far = way * Math.min(Math.abs(amount), Math.max(0, room))
      x += dx * far
      y += dy * far
    }
    push(fx, fy, lunge)
    push(-fy, fx, sway)
    this.x = x
    this.y = y
    this.eye = eye + bob - drop
    this.roll = Math.abs(this.lean) > 0.002 ? roll + this.lean : roll
  }

  /** Gdzie stoi gracz. Kto trafił na płytkę inaczej niż pieszo, zaczyna tuż za jej progiem. */
  private poseOf(state: GameState, index: PlayerIndex): Pose {
    const { cell, heading } = state.players[index]
    const known = this.poses[index]
    if (known?.cell === cellKey(cell)) return known
    const waits = !known && index > 0 && sameCell(cell, { x: 0, y: 0 })
    const spot = waits ? WAITING[index] : standingPlace(cell, heading)
    const yaw = waits ? bearingTo(spot, standingPlace(cell, state.players[0].heading)) : heading * QUARTER
    return (this.poses[index] = { cell: cellKey(cell), ...spot, yaw, nod: 0 })
  }

  /** Nietoperz patrzy tam, gdzie zaraz będzie, więc w zakręt wchodzi przed progiem. */
  private steerFlight(phase: Air, elapsed: number, place: Cell, dt: number): void {
    const t = flown(phase, elapsed)
    const ahead = this.flight!(Math.min(t + 0.55, phase.path.length - 1 + FINAL_LEG))
    if (distance(place, ahead) < 0.05) return
    const left = turnBetween(this.yaw, bearingTo(place, ahead))
    this.yaw += left * (1 - Math.exp(-dt * 6))
    this.bank += (Math.max(-0.7, Math.min(0.7, left)) - this.bank) * (1 - Math.exp(-dt * 4))
  }

  /** Krok gracza w tej klatce: własny, przez próg albo do tego, czym się właśnie zajmuje. */
  private move(state: GameState, tile: Tile, pose: Pose, elapsed: number, dt: number): void {
    const { phase, tiles } = state
    const { route, haunt, start } = this
    const from: Cell = { x: pose.x, y: pose.y }
    const put = ({ x, y }: Cell) => {
      pose.x = x
      pose.y = y
    }
    this.crossing = null
    this.passage = 0
    this.duck = 0
    if (haunt && phase.name === 'walk') {
      // Oczy dochodzą do samego lica muru, a przez jego wnętrze gracz przeskakuje w zupełnej ciemności.
      const t = clamp01(elapsed / walkTime(phase))
      const before = clamp01(t / TO_THRESHOLD.dark)
      const after = clamp01((t - TO_THRESHOLD.dark) / (1 - TO_THRESHOLD.dark))
      this.passed = after > 0
      const [a, b, part] = this.passed ? [haunt.out, haunt.end, after * (2 - after)] : [start, haunt.into, smooth(before)]
      put({ x: mix(a.x, b.x, part), y: mix(a.y, b.y, part) })
      this.passage = !this.passed ? before : after < EMERGE ? 1 + Math.max(0.001, after / EMERGE) : 0
    } else if (this.flight && isAir(phase)) {
      put(this.flight(flown(phase, elapsed)))
    } else if (route) {
      const t =
        phase.name === 'walk' ? crossingProgress(phase, elapsed, route.door) : phase.name === 'crawl' ? crawlProgress(elapsed) : clamp01(elapsed / (phase.name === 'pounce' ? DURATION.pounceStep : DURATION.retreatStep))
      put(route.at(t))
      this.passed = t >= route.door
      if (phase.name === 'walk') {
        // Wszystko liczy się z drogi, a nie z zegara, więc zawsze zgadza się z tym, gdzie są oczy.
        const before = clamp01(t / route.door)
        const after = clamp01((t - route.door) / (1 - route.door))
        this.duck = this.passed ? 1 - smooth(after) : smooth(before)
        if (phase.placed) this.passage = !this.passed ? before : after < EMERGE ? 1 + Math.max(0.001, after / EMERGE) : 0
      }
    } else if (phase.name === 'explore') {
      this.stroll(state, tile, pose, dt)
    } else if (phase.name === 'portalIn') {
      // Krok prosto w wir; reszty dopełnia zawirowanie całego obrazu.
      const t = smooth(elapsed / (DURATION.portalIn * 0.9))
      const rift = thresholdOf(tile, tile.portal!, -0.06)
      put({ x: mix(start.x, rift.x, t), y: mix(start.y, rift.y, t) })
    } else {
      const goal = this.taskPlace(state, tile, pose)
      if (goal) {
        // Leżący dochodzi na miejsce dopiero, gdy wstanie.
        const rate = 1 - Math.exp(-dt * 6 * smooth(risingAt(phase, elapsed) ?? 1))
        put(settle(tiles, tile, { x: mix(pose.x, goal.x, rate), y: mix(pose.y, goal.y, rate) }))
      }
    }
    const gone = distance(from, pose)
    this.steps += gone
    if (phase.name === 'walk') this.pace += (gone / Math.max(dt, 0.001) - this.pace) * (1 - Math.exp(-dt * 8))
    else if (phase.name !== 'explore') this.pace = 0
  }

  /** Bot chodzi po płytce tak jak człowiek: obraca się i idzie przed siebie. Zwraca kąt, w który chce patrzeć. */
  private pilot(state: GameState, tile: Tile, pose: Pose): number | null {
    const { tiles } = state
    const { errand } = this
    this.walking = 0
    if (errand === null) return null
    let goal: Cell | null
    if (typeof errand === 'number') {
      const breaches = breachesOf(state)
      this.arrived ||= touchedThreshold(tiles, tile, pose, this.yaw, breaches) === errand
      const into = vectorOf(errand)
      const aside = Math.abs((pose.x - tile.x) * into.y - (pose.y - tile.y) * into.x)
      const far = breaches.includes(errand) ? wallAt(tiles, tile, errand) : 0.5
      // Z bocznej odnogi korytarza idzie najpierw na środek.
      goal = tile.kind === 'corridor' && aside > 0.1 ? tile : { x: tile.x + into.x * far, y: tile.y + into.y * far }
    } else {
      const fire = errand === 'fire' ? fireNearby(state) : null
      const torch = fire === 'torches' ? nearestTorch(state, tile, pose) : null
      if (torch) goal = { x: torch.x + torch.nx * 0.28, y: torch.y + torch.ny * 0.28 }
      else goal = fire === 'magic' || fire === 'player' ? null : postOf(tiles, tile, pose, currentPlayer(state).heading)
      this.arrived ||= !goal || distance(pose, goal) < NEARBY
    }
    if (this.arrived || !goal) return this.yaw
    const course = bearingTo(pose, goal)
    if (Math.abs(turnBetween(this.yaw, course)) < BOT_TURN.walks) this.walking = 1
    return course
  }

  /** Swobodny marsz: mury zatrzymują, a przekroczenie progu to już ruch na sąsiednią płytkę. */
  private stroll(state: GameState, tile: Tile, pose: Pose, dt: number): void {
    const { tiles } = state
    const wish = (this.walking > 0 ? WALK_SPEED.ahead : this.walking < 0 ? -WALK_SPEED.back : 0) * (currentPlayer(state).riding ? RIDE.speed : 1)
    this.pace += (wish - this.pace) * (1 - Math.exp(-dt * 11))
    if (wish === 0 && Math.abs(this.pace) < 0.02) this.pace = 0
    if (this.pace !== 0) {
      const angle = this.pace > 0 ? steer(tile, pose, this.yaw) : this.yaw
      const far = this.pace * dt
      const { x, y } = settle(tiles, tile, { x: pose.x + Math.sin(angle) * far, y: pose.y - Math.cos(angle) * far })
      // Pod ścianą krok zwalnia, więc głowa przestaje się kołysać.
      const held = distance(pose, { x, y }) / Math.abs(far)
      pose.x = x
      pose.y = y
      if (held < 0.25) this.pace *= Math.exp(-dt * 14)
    }
    const touched = this.walking > 0 ? touchedThreshold(tiles, tile, pose, this.yaw, breachesOf(state)) : null
    if (touched === null) this.armed = true
    else if (this.armed) this.crossing = touched
  }

  /** Miejsce, w którym gracz staje do walki albo do pracy; null, gdy zostaje tam, gdzie jest. */
  private taskPlace(state: GameState, tile: Tile, pose: Pose): Cell | null {
    const { phase, tiles } = state
    const { heading } = currentPlayer(state)
    if (phase.name === 'maul') {
      // Doskakuje do ofiary, ale nie wchodzi jej na głowę.
      const { x, y } = this.companion
      const away = distance(pose, this.companion) || 1
      // Przed oczami człowieka zostaje trochę dalej, żeby było widać całą paszczę.
      const near = isBotTurn(state) ? 0.36 : 0.23
      return away < near + 0.01 ? null : { x: x + ((pose.x - x) / away) * near, y: y + ((pose.y - y) / away) * near }
    }
    if (phase.name === 'scout' || phase.name === 'dig') {
      const { x, y } = vectorOf(phase.dir)
      return { x: tile.x + x * 0.3, y: tile.y + y * 0.3 }
    }
    if (isDuel(phase) || BUSY.has(phase.name)) return postOf(tiles, tile, pose, heading)
    if (phase.name !== 'relight') return null
    const fire = fireNearby(state)
    if (fire === 'circle') return postOf(tiles, tile, pose, heading)
    const torch = fire === 'torches' ? nearestTorch(state, tile, pose) : null
    return torch && { x: torch.x + torch.nx * 0.28, y: torch.y + torch.ny * 0.28 }
  }

  /** Kto czeka, ustępuje miejsca temu, kto właśnie gra, schodzi z drogi potworowi i nie wchodzi na innych czekających. */
  private makeRoom(state: GameState, tile: Tile, me: Cell, dt: number): void {
    this.others = otherIndexes(state).map((index) => ({ index, pose: this.poseOf(state, index) }))
    const partner = partnerOf(state)
    const close = this.others.find(({ index, pose }) => (partner === null ? pose.cell === cellKey(tile) : index === partner)) ?? this.others[0]
    this.companion = close?.pose ?? NOBODY
    const waiting: Cell[] = []
    for (const { index, pose } of this.others) {
      if (pose.cell !== cellKey(tile) || state.players[index].downed) continue
      this.stepAside(state, tile, me, pose, waiting, dt)
      waiting.push(pose)
    }
  }

  private stepAside(state: GameState, tile: Tile, me: Cell, other: Pose, waiting: readonly Cell[], dt: number): void {
    const crowd = [...waiting.map((spot) => ({ spot, space: QUEUE_SPACE })), { spot: me, space: PERSONAL_SPACE }, ...(tile.monster ? [{ spot: tile, space: PERSONAL_SPACE }] : [])]
    for (const { spot: near, space } of crowd) {
      const away = distance(near, other)
      if (away >= space) continue
      // Najpierw w bok, żeby nie iść przed graczem przez całą płytkę.
      const [dx, dy] = away > 0.01 ? [(other.x - near.x) / away, (other.y - near.y) / away] : [0, 0]
      const fx = Math.sin(this.yaw)
      const fy = -Math.cos(this.yaw)
      const side = dx * -fy + dy * fx < 0 ? -1.2 : 1.2
      const sx = dx - fy * side
      const sy = dy + fx * side
      const step = Math.min(space - away, dt * 1.4) / (Math.hypot(sx, sy) || 1)
      Object.assign(other, settle(state.tiles, tile, { x: other.x + sx * step, y: other.y + sy * step }))
    }
    // Zapędzony w róg przeciska się obok i staje za plecami, więc nigdy nie zagrodzi przejścia.
    if (distance(me, other) < SQUEEZE) {
      const behind = { x: me.x - Math.sin(this.yaw) * PERSONAL_SPACE, y: me.y + Math.cos(this.yaw) * PERSONAL_SPACE }
      const place = settle(state.tiles, tile, behind)
      if (distance(me, place) > SQUEEZE) Object.assign(other, place)
    }
  }

  /** Kąt, do którego głowa sama się obraca w tym etapie; null – nie rusza się. */
  private goalOf(state: GameState, elapsed: number, place: Cell): number | null {
    const { phase, tiles } = state
    const { from, heading } = journeyOf(state, elapsed)
    const tile = tileAt(tiles, from)!
    /** Punkt na osi przejścia: 0 to jego próg, a dalej jest już sąsiednia płytka. */
    const beyond = (dir: Dir, far: number): number => bearingTo(place, thresholdOf(from, dir, far))
    switch (phase.name) {
      case 'walk':
        return beyond(phase.dir, 1) + this.aside
      case 'retreat':
      case 'pounce':
        return beyond(phase.dir, 0.3 + 0.8 * clamp01((elapsed / (phase.name === 'pounce' ? DURATION.pounceStep : DURATION.retreatStep)) * 1.5))
      case 'hunt': {
        // Wzrok biegnie za wybranym pasem krwi.
        const [here, next] = phase.options[phase.choice].path
        return next ? bearingTo(place, { x: here.x + (next.x - here.x) * 0.5, y: here.y + (next.y - here.y) * 0.5 }) : bearingTo(place, this.companion)
      }
      case 'maul':
        return bearingTo(place, this.companion)
      case 'crawl':
        return beyond(phase.dir, 0.3 + 0.8 * clamp01(crawlProgress(elapsed) * 1.3))
      case 'scout':
      case 'lure':
      case 'dig':
      case 'bury':
        return beyond(phase.dir, 0.4)
      case 'choose':
      case 'portal':
      case 'portalIn':
        return beyond(currentPlayer(state).dir, 0.4)
      case 'portalOut':
      case 'batLand':
        return heading * QUARTER
      case 'scareLeap':
        return phase.from * QUARTER
      case 'relight': {
        const fire = fireNearby(state)
        // Do czarów nie trzeba się nigdzie obracać.
        if (fire === 'magic') return null
        if (fire === 'player') return bearingTo(place, this.companion)
        const torch = fire === 'torches' ? nearestTorch(state, tile, place) : null
        return torch ? bearingTo(place, torch) : this.front
      }
      default:
        return 'by' in phase && isScare(phase.by) ? this.goal : this.front
    }
  }
}

const NOBODY: Pose = { cell: '', x: 0, y: 0, yaw: 0, nod: 0 }

/** Kogo dotyczy ten etap oprócz grającego; null, gdy nikogo. */
function partnerOf(state: GameState): PlayerIndex | null {
  const { phase } = state
  if (phase.name === 'hunt') return phase.options[phase.choice].victim
  if (phase.name === 'maul' || phase.name === 'loot' || phase.name === 'pounce' || phase.name === 'curseStrike' || phase.name === 'hexCast' || phase.name === 'hexStrike') return phase.victim
  if (phase.name === 'glide' || phase.name === 'perch') return phase.host
  return phase.name === 'relight' ? lenderOf(state) : null
}

/** Pochodnia, od której gracz zapali świecę. */
export function nearestTorch(state: GameState, tile: Tile, spot: Cell): Torch | null {
  return geometryOf(state.tiles, tile).torches.reduce<Torch | null>((best, torch) => (!best || distance(spot, torch) < distance(spot, best) ? torch : best), null)
}

/** Jak daleko od środka płytki leży gracz. */
const LYING_STAND = 0.3
/** Najniżej, jak schodzą oczy przy uniku. */
const LOW = 0.085
/** Łowca leży na wznak, z głową opadającą na bok. Szamanka leży na boku, a Kmicic na brzuchu, z uniesioną głową. Czarna dama unosi się tuż nad ziemią. */
const LYING: Record<HeroKind, { eye: number; roll: number }> = {
  kmicic: { eye: 0.1, roll: 0.09 },
  szamanka: { eye: 0.075, roll: 1.18 },
  dama: { eye: 0.13, roll: -0.8 },
  lowca: { eye: 0.09, roll: -0.35 },
  papug: { eye: 0.085, roll: 0.5 },
  wernyhora: { eye: 0.095, roll: 0.22 },
  spawacz: { eye: 0.09, roll: -0.5 },
  krasnal: { eye: 0.11, roll: 0.9 },
}

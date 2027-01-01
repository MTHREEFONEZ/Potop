import { DURATION, FEAR_MAX } from '../game/config.ts'
import { cellKey, inGlow, neighbour, passageAt, portalsAwake, sameCell, tileAt } from '../game/dungeon.ts'
import {
  bodyOf,
  breachesOf,
  canCrawl,
  currentPlayer,
  currentTile,
  damageOf,
  fireNearby,
  givesLight,
  HUMAN,
  idleState,
  isBotTurn,
  isCombat,
  isFencing,
  isGhost,
  isHotseat,
  isIntro,
  isScare,
  isWeapon,
  victimsOf,
  trailsOf,
  wieldedBy,
} from '../game/reducer.ts'
import type { Cell, Dir, GameState, ItemKind, Monster, Phase, Player, PlayerIndex, SpellKind, Tile, Tiles } from '../game/types.ts'
import { actOf, bystanderPose, type Act } from './acting.ts'
import {
  bodyAt,
  BOSS,
  CAST,
  EYE,
  insight,
  MAUL,
  TURNING,
  crawlProgress,
  flown,
  GLIDE,
  MORPH,
  PERCH,
  risingAt,
  FOCAL,
  GUST,
  HOARD_RISES,
  isDuel,
  journeyOf,
  PICKUP,
  nearestTorch,
  RELIGHT,
  SIP,
  smooth,
  UNLOCK_REACH,
  walkProgress,
  type Camera,
  type Marks,
  type Pose,
} from './camera.ts'
import { drawBat, drawMorph, drawOwnWings, drawRush, SMOKE } from './bat.ts'
import { drawBreach, DUST_MOTES } from './breach.ts'
import { HAND_UNITS } from './closeup.ts'
import { bladeTarget, BLOOD, drawBlade, drawClaws, DUST, foeStance, gateOf, lungeOf, mirrorOf, SECOND_CUT, SHOT, SPLINTERS, type BladePose, type FoeStance } from './combat.ts'
import { drawRewind, nailMove } from './exorcism.ts'
import { drawBurst, drawTag, drawEmber, drawGale, drawSparkle, drawWick } from './effects.ts'
import { drawFlyingEye, EYE_UNIT } from './eye.ts'
import { candleOf, drawFigure, FIGURE_UNIT } from './figures.ts'
import { BURST, CUT, filmOf, finaleOf, gloomOf, HIT, isBloody, isFilmed, poolsOf, ripOf, type Film, type Finale } from './finisher.ts'
import { ARCH_TOP, CEILING, DOOR, geometryOf, ROOM, type Door, type Panel, type Prop } from './geometry.ts'
import { Gpu, type Halo, type Mood, type Puff } from './gpu.ts'
import { denOf, FLOCK_SIZE, flockNow, floodOf, onRing, peekNow, PEEK_ASIDE, PULSE, saltOf, zeberTile, type Den } from './haunting.ts'
import { drawCandleHand, drawCaneHand, drawCoat, drawFreeHand, drawNailing, drawPocket, LEAN, mirrored, outfitOf, POCKET, type Outfit } from './hands.ts'
import { bearingTo, distance, QUARTER, turnBetween, vectorOf } from './gaze.ts'
import { flameOf, shadowsFrom, type Light } from './lights.ts'
import { drawMonster, MONSTERS } from './monsters.ts'
import { drawCrow, drawFeatherGate, drawHoard, drawLunge, drawPeek, HOARD_UNIT } from './zeber.ts'
import { drawDizzyStars, drawSpellCast, drawSpellFlight, drawSpellHit } from './spells.ts'
import { drawPhantom, phantomStance } from './phantoms.ts'
import type { BodyPose } from './poses.ts'
import { C, PLAYER_LOOKS, tones, type Color } from './palette.ts'
import { Raycaster, type Eye, type Shade, type VisibleTile } from './raycast.ts'
import { DATA } from './shaders.ts'
import { Brush, hash2, PixelBuffer, wave, type BrushOptions, type Ink } from './spray.ts'
import {
  CHEST_WIDTH,
  drawFlame,
  drawChest,
  drawProp,
  drawStone,
  drawTorch,
  PROP_UNIT,
} from './sprites.ts'
import { HORIZON, Spectator, STYLE } from './spectator.ts'
import { View } from './view.ts'
import { wallAt } from './walking.ts'
import { DREAD, drawLurkingEyes, drawWatcher, visionNow, WATCHER_HEIGHT } from './visions.ts'
import { drawItem, ITEM_SIZE, layItem } from './weapons.ts'
import { drawFountain, drawHearts, FOUNTAIN_WATER, FOUNTAIN_WIDTH, RIFT_MOTES, WATER_MOTES } from './wonders.ts'

/** Na monitorach 120 Hz i szybszych wystarczy rysować co drugą klatkę. */
const MIN_FRAME_MS = 9.5
/** Tyle płytek w przód sięga wzrok; dalszą, o ile nic w niej nie świeci, kryje aura. */
const SIGHT = 2
const MAX_STEPS = 7
const CANDLE_REACH = 2.7
const TORCH_REACH = 1.45
/** Promień czerwonego kręgu na płytce startowej. */
const CIRCLE = 0.262
/** Bok jednostki rysunku źródła w płytkach lochu i wysokość lustra wody. */
const FOUNTAIN_UNIT = 0.3 / FOUNTAIN_WIDTH
const WATER_LEVEL = FOUNTAIN_WATER * FOUNTAIN_UNIT
/** Wielkość odłamka lecącego z trafionego potwora, w płytkach lochu. */
const SPLINTER = 0.0052
/** Tyle przed środkiem płytki stoi potwór trafiony zaklęciem. */
const FOE_AHEAD = 0.17
/** Światło Szamanki unosi się nad środkiem każdego oświetlonego pola. */
const WISP_HEIGHT = 0.43

const fract = (v: number): number => v - Math.floor(v)
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
/** Zeber ledwie mieści się pod sklepieniem korytarza, a w komnacie prostuje grzbiet. */
const BOSS_SIZE = { corridor: 0.9, chamber: 1 } as const

/**
 * Skąd patrzymy: `eyes` – oczami gracza, który ma turę; `watch` – spod sklepienia na cudzą turę;
 * `film` – z boku na wykończeniówkę; `body` – oczami własnej postaci, która w cudzej turze stoi i czeka; `ride` – z zewnątrz na siebie samego, gdy zmienia się w nietoperza.
 */
type Mode = 'eyes' | 'ride' | 'watch' | 'body' | 'film'

/** Gracz, którego widać z zewnątrz. */
interface Actor {
  index: PlayerIndex
  player: Player
  /** Płytka, na której właśnie jest. */
  cell: Cell
  pose: Pose
  /** Czy ma turę; wtedy `act` mówi, co robi jego ciało. */
  active: boolean
  act: Act | null
  /** Ułożenie ciała, gdy nie stoi spokojnie. */
  body: BodyPose | null
  /** Jak mocno płonie jego świeca: 0 – zgaszona, 1 – normalnie. */
  flame: number
}

export interface Hotspot {
  kind: 'item' | 'chest'
  left: number
  right: number
  top: number
  bottom: number
}

/** Przedmioty na jednej płytce leżą obok siebie, a nie jeden na drugim. */
const ITEM_SPOTS: readonly (readonly [number, number])[] = [[0, 0], [0.13, 0.04], [-0.13, 0.05], [0.05, -0.12], [-0.08, -0.1]]

/** Dokłada obiekt do kolejki: miejsce w lochu, skala i rysunek. */
type Add = (
  view: VisibleTile,
  x: number,
  y: number,
  height: number,
  unit: number,
  draw: (options: BrushOptions) => void,
  extra?: { glow?: number; bias?: number },
) => void

/** Obiekty do narysowania; te dalsze idą pierwsze. */
type Queue = { z: number; draw: () => void }[]

const isStart = (cell: Cell): boolean => cell.x === 0 && cell.y === 0

/** Strzałka na podłodze przed przejściem, na które patrzy gracz: ciemność, znana droga i teleport. */
const WAY_INK: Record<'dark' | 'open' | 'portal', Ink> = {
  dark: { ramp: tones(3, '#8f6a2c', '#d9a066', '#fbf236'), glows: true, grain: 0.3 },
  open: { ramp: tones(3, '#4b692f', '#6abe30', '#99e550'), glows: true, grain: 0.3 },
  portal: { ramp: tones(3, '#1d6f63', '#34bd98', '#9ff2dc'), glows: true, grain: 0.3 },
}

const WISP = {
  outer: { ramp: tones(4, '#157a6c', '#34bd98', '#8ff0d8'), glows: true, grain: 1.2 },
  core: { ramp: tones(3, '#bffbea', '#ffffff'), glows: true, grain: 0.3 },
} satisfies Record<string, Ink>

/** Płytki w zasięgu wzroku: dwie w przód, a dalej tylko te, w których coś świeci. */
function inSight(tiles: Tiles, from: Cell, glows: (tile: Tile) => boolean): Set<string> {
  const start = tileAt(tiles, from)!
  const steps = new Map<string, number>([[cellKey(from), 0]])
  const queue = [start]
  for (const tile of queue) {
    const step = steps.get(cellKey(tile))! + 1
    if (step > MAX_STEPS) continue
    for (const { dir } of geometryOf(tiles, tile).doors) {
      const cell = neighbour(tile, dir)
      const key = cellKey(cell)
      if (steps.has(key) || passageAt(tiles, tile, dir) !== 'open') continue
      const next = tileAt(tiles, cell)!
      if (step > SIGHT && !glows(next)) continue
      steps.set(key, step)
      queue.push(next)
    }
  }
  return new Set(steps.keys())
}

/** Tyle kropel krwi leży między środkami dwóch pól. */
const TRAIL_DROPS = 11
const TRAIL_INK = {
  hero: {
    dry: { ramp: tones(3, '#5a0b14', '#8f141f'), glows: true, grain: 0.6 },
    wet: { ramp: tones(3, '#8f141f', '#d0202c'), glows: true, grain: 0.6 },
    fresh: { ramp: tones(3, '#d0202c', '#ff6a55', '#ffc2a0'), glows: true, grain: 0.5 },
  },
  monster: {
    dry: { ramp: tones(3, '#2c060c', '#4a0c14'), glows: true, grain: 0.6 },
    wet: { ramp: tones(3, '#4a0c14', '#7c1620'), glows: true, grain: 0.6 },
    fresh: { ramp: tones(3, '#7c1620', '#c22630'), glows: true, grain: 0.5 },
  },
} satisfies Record<string, Record<string, Ink>>
/** Kałuża: żywa czerwień w świetle, prawie czarna w mroku. Każda plama ma jeden odcień, więc sąsiednie zlewają się w jedną taflę. */
const POOL_TONES = tones(12, '#0e0308', '#2c0810', '#520d16', '#7c141d', '#98202a')
const POOL_INKS: readonly Ink[] = POOL_TONES.map((_, i) => ({ ramp: [POOL_TONES[i], POOL_TONES[Math.min(POOL_TONES.length - 1, i + 1)]], glows: true, grain: 0.9 }))
const LENS_INK: Ink = { ramp: tones(4, '#4a0c14', '#8f141f', '#c8303a'), glows: true, grain: 0.7 }
interface Pool {
  x: number
  y: number
  size: number
  seed: number
}
/** Powietrze, które pędzi obok lecącego Papuga, i jego pogubione pióra. */
const AIR = tones(6, '#16304e', '#2a6aa8', '#8fc4ec', '#ffffff')
/** Zeber biegnie po ścianach z taką prędkością, a do ataku rzuca się z dużo większą (w radianach na sekundę). */
const PROWL = { calm: 3, rush: 12 } as const
/** Strzępy płaszcza, które lecą na boki, gdy ciało pęka. */
const TATTERS = [C.greyDark, C.night, C.brownDark, C.greyMid] as const

export class SceneRenderer {
  /** Miejsca na ekranie, w które można kliknąć (klucz na podłodze, skrzynia). */
  hotspots: Hotspot[] = []

  private readonly canvas: HTMLCanvasElement
  private readonly camera: Camera
  /** Oczy własnej postaci w cudzej turze. */
  private readonly body: Camera
  /** Czy w cudzej turze patrzymy oczami własnej postaci, a nie spod sklepienia. */
  inside = false
  /** Czy bestia właśnie rozszarpuje tego, czyimi oczami patrzymy. */
  private mauled = false
  private mode: Mode = 'eyes'
  /** Podgląd cudzej tury i to samo latające oko widziane przez tego, kto gra. */
  private readonly lens = new Spectator()
  private readonly drone = new Spectator()
  private cast: Actor[] = []
  private gpu: Gpu | null
  private readonly view = new View()
  private readonly rays = new Raycaster()
  private readonly stillness = window.matchMedia('(prefers-reduced-motion: reduce)')
  /** Czy punktu modelu, odległego o `z`, nie zasłania mur. */
  private readonly seen = (x: number, y: number, z: number): boolean => this.view.isOpen(x, y, z - 0.02)
  /** Pierwszy plan: dłonie, ślady pazurów, pył. */
  private front = new PixelBuffer(1, 1)
  /** Z której strony ekranu uderza zjawa, której gracz nie zauważył (-1 albo 1). */
  private scareSide = 1
  private eye: Eye = { x: 0, y: 0, h: 0, fx: 0, fy: -1, focal: 1, horizon: 0, center: 0 }
  private phaseId = -1
  private phaseStart = 0
  private last = 0
  /** Strach aktywnego gracza (0–1), wygładzony w czasie. */
  private dread = 0
  /** Na ile wzrok przywykł do ciemności, odkąd zgasła świeca (0–1). */
  private night = 0
  private owner = -1
  private blade: BladePose | null = null
  /** Druga szabla Kmicica, w ręce, która zwykle trzyma świecę. */
  private guard: BladePose | null = null
  /** 0–1: jak wysoko Łowca niesie przebitą lewą dłoń i jak mocno opiera się na lasce. */
  private sore = 0
  private prop = 0
  /** Sekundy od poprzedniej klatki. */
  private step = 0
  /** Gdzie na obwodzie komnaty jest teraz Zeber (patrz `onRing`). */
  private den = 0
  /** Ujęcie kamery filmowej; null poza wykończeniówką. */
  private film: Film | null = null
  /** Krew, która została po rozszarpanych potworach, według płytek. */
  private readonly stains = new Map<string, readonly Pool[]>()

  constructor(canvas: HTMLCanvasElement, camera: Camera, body: Camera) {
    this.canvas = canvas
    this.camera = camera
    this.body = body
    this.gpu = new Gpu(canvas)
    // System może na chwilę odebrać kartę graficzną (uśpienie, nowy sterownik).
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      this.gpu = null
    })
    canvas.addEventListener('webglcontextrestored', () => {
      this.gpu = new Gpu(canvas)
      this.gpu.resize(this.front.width, this.front.height)
    })
  }

  resize(width: number, height: number): void {
    this.canvas.width = width
    this.canvas.height = height
    this.front = new PixelBuffer(width, height)
    this.gpu?.resize(width, height)
    this.last = 0
  }

  /** Rysuje klatkę; zwraca false, gdy na nią jeszcze za wcześnie. */
  render(state: GameState, now: number): boolean {
    const { gpu, camera, front, view, rays } = this
    if (!gpu || now - this.last < MIN_FRAME_MS) return false
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    if (state.phaseId !== this.phaseId) {
      this.phaseId = state.phaseId
      this.phaseStart = now
    }
    const elapsed = now - this.phaseStart
    const time = now / 1000

    camera.calm = this.body.calm = this.stillness.matches
    camera.clock = time
    camera.awe = state.phase.name !== 'event' && currentTile(state).monster?.kind === 'zeber' ? (1 - Math.cos(this.den)) / 2 : 0
    camera.update(state, elapsed, dt, time)
    const near = insight(state.phase, elapsed)
    this.step = dt
    const filmed = isFilmed(state.phase, elapsed) && !(isBotTurn(state) && this.inside)
    const mode: Mode = filmed ? 'film' : !isBotTurn(state) ? (near < 1 ? 'ride' : 'eyes') : this.inside ? 'body' : 'watch'
    /** Gra widziana z miejsca tego, czyimi oczami patrzymy; null, gdy patrzy latające oko. */
    const own = mode === 'eyes' || mode === 'ride' ? state : mode === 'body' ? idleState(state) : null
    if (mode === 'body') {
      this.body.borrow(camera, HUMAN, this.mode !== 'body')
      this.body.struck = (state.phase.name === 'curseStrike' || state.phase.name === 'maul') && state.phase.victim === HUMAN ? (state.phase.name === 'maul' ? elapsed - MAUL.falls + 300 : elapsed) : null
      this.mauled = state.phase.name === 'maul'
      // Napadnięty odwraca się do bestii.
      if (this.mauled) this.body.yaw += turnBetween(this.body.yaw, bearingTo(this.body, camera)) * (1 - Math.exp(-dt * 9))
      this.body.update(own!, elapsed, dt, time)
      this.body.giveBack(camera, HUMAN)
    }
    if (mode !== this.mode) {
      this.blade = null
      this.guard = null
    }
    this.mode = mode
    this.cast = this.castOf(state, elapsed, time)

    const fear = own ? currentPlayer(own).fear / FEAR_MAX : 0
    const flame = own ? flameLevel(own, elapsed, time) : 0
    const night = own ? 1 - Math.min(1, flame * 1.6) : WATCH_NIGHT
    const owner = own ? own.current : -1
    if (this.owner === owner) {
      this.dread += (fear - this.dread) * (1 - Math.exp(-dt * 2.5))
      // Oczy przyzwyczajają się do mroku powoli, a oślepia je światło od razu.
      this.night += (night - this.night) * (1 - Math.exp(-dt * (night > this.night ? 1.3 : 9)))
    } else {
      this.dread = fear
      this.night = night
    }
    if (fear === 1 && this.dread > 0.985) this.dread = 1
    this.owner = owner

    if (mode === 'watch') this.lens.update(state, camera, 'lens', elapsed, dt, time)
    else if (mode === 'ride') this.lens.update(state, camera, 'lens', elapsed, dt, time, near)
    else if (mode === 'eyes' && !isIntro(state.phase)) this.drone.update(state, camera, 'drone', elapsed, dt, time)
    const finale = finaleOf(state.phase, elapsed)
    this.film = finale && mode === 'film' ? filmOf(state, finale, camera.front, camera.self, time, this.stillness.matches) : null
    if (isIntro(state.phase)) this.stains.clear()
    else if (finale) this.stains.set(cellKey(currentPlayer(state).cell), poolsOf(finale, state))
    const { eyes, film } = this
    const lens = film ?? this.lens
    /** Ile w obrazie jest z oczu gracza, a ile z latającego oka. */
    const part = mode === 'watch' || mode === 'film' ? 0 : mode === 'ride' ? near : 1
    const place = part ** 3
    const yaw = part === 1 ? eyes.yaw + eyes.twist : lens.yaw + turnBetween(lens.yaw, eyes.yaw) * part
    const roll = film ? film.roll : eyes.roll * part
    view.frame(front.width, front.height, roll)
    this.eye = {
      x: mix(lens.x, eyes.x, place),
      y: mix(lens.y, eyes.y, place),
      h: mix(lens.h, eyes.eye, place),
      fx: Math.sin(yaw),
      fy: -Math.cos(yaw),
      focal: front.height * mix(film ? film.focal : STYLE.lens.focal, FOCAL, part),
      horizon: front.height * (HORIZON - mix(lens.tilt, eyes.tilt, part)),
      center: front.width / 2,
    }
    this.hotspots = []

    const tiles = this.collect(state, own, elapsed, time, flame)
    rays.scan(view, this.eye, tiles)
    const mood = this.moodOf(state, own, roll, elapsed, time)
    const puffs = tiles.flatMap((visible) => visible.veils.flatMap((veil) => this.puffsOf(visible, veil, time)))
    puffs.push(...this.mistOf(state, tiles, elapsed, time))
    puffs.sort((a, b) => b.z - a.z)
    gpu.drawWorld(view, this.eye, tiles, rays.faces, this.halos(tiles, state, own, elapsed, time, flame), puffs, mood)

    this.drawObjects(state, own, tiles, elapsed, time)
    // Klikać można tylko w to, po co sięga własna ręka.
    if (mode !== 'eyes') this.hotspots = []
    front.clear()
    if (mode !== 'eyes') this.drawOutside(state, elapsed, time)
    camera.marks = mode === 'watch' ? this.marksOf(state) : null
    if (own) this.drawFront(own, elapsed, dt, time, flame)
    if (finale && mode === 'film') this.drawGore(finale)
    gpu.finish(view, front, mood)
    return true
  }

  /** Strach, wiatr, krew na brzegach ekranu i inne rzeczy, które zmieniają cały obraz. */
  private moodOf(real: GameState, own: GameState | null, roll: number, elapsed: number, time: number): Mood {
    const state = own ?? real
    const { phase } = state
    const { dread, front } = this
    const camera = this.eyes
    const fighting = isCombat(phase)
    const fading = (length: number) => 1 - clamp01(elapsed / length)
    const beast = bodyAt(state, elapsed) === 'bestia'
    let circle = currentPlayer(state).candle || beast ? 0 : 0.34
    circle += flareOf(real.phase, elapsed) * 1.1
    const mood: Mood = {
      time,
      dread,
      circle,
      night: this.night,
      roll,
      waves: fighting ? 0 : Math.max(0, dread - DREAD.waves) * 3.4 * (front.height / HAND_UNITS),
      tunnel: isIntro(phase) ? 0 : fighting ? dread * 0.6 : dread,
      // Bestia widzi świat na czerwono.
      red: beast && own ? 0.16 : 0,
      violet: 0,
      shown: 1,
      gale: galeOf(state, elapsed),
      lurk: [0, 0, 0],
      warp: 0,
      passage: isIntro(phase) || !own ? 0 : camera.passage,
      blur: isIntro(phase) || !own ? 0 : camera.blur * front.height,
      lids: isIntro(phase) || !own ? 1 : camera.lids,
    }
    if (!own) {
      // Oko pod sklepieniem nie czuje bólu ani strachu; widzi tylko, że zaczyna się nowa tura.
      if (phase.name === 'rise' || (phase.name === 'turnIntro' && !phase.awake)) mood.shown = smooth((elapsed - 250) / 800)
      mood.gale = phase.name === 'gust' ? mood.gale * 0.6 : 0
      const finale = this.film && finaleOf(phase, elapsed)
      if (finale) {
        // Dookoła sam mrok, a przy każdym ciosie obraz zalewa krew.
        const since = finale.gore !== null ? finale.gore - BURST : finale.blow ? finale.at - HIT : -1
        mood.tunnel = 0.5
        mood.red = 0.1 + (since > 0 ? (finale.gore !== null ? 1.1 * Math.exp(-since / 380) : 0.75 * Math.exp(-since / 150)) : 0) * (this.stillness.matches ? 0.35 : 1)
        if (phase.name === 'finish' && phase.step === 0) mood.shown = smooth((elapsed - CUT) / 180)
      }
      return mood
    }
    if (camera.struck !== null) {
      if (real.phase.name === 'maul') mood.red = 1.2 * fading(DURATION.maul)
      else mood.violet = 0.9 * fading(DURATION.curseStrike)
    }
    const den = zeberTile(real)
    if (den && !isIntro(phase)) {
      // W pobliżu Zebera krew dudni w skroniach.
      const { cell } = currentPlayer(state)
      const away = Math.abs(den.x - cell.x) + Math.abs(den.y - cell.y)
      const close = away === 0 ? 1 : away === 1 ? 0.5 : 0
      const beat = Math.exp(-fract(time / PULSE) * 9) + 0.6 * Math.exp(-fract(time / PULSE - 0.16) * 11)
      mood.tunnel = Math.max(mood.tunnel, close * 0.55)
      mood.red += close * 0.13 * beat
    }
    if (real.phase.name === 'finish') {
      mood.tunnel = Math.max(mood.tunnel, 0.5 * smooth(elapsed / CUT))
      if (elapsed < CUT && this.mode === 'eyes') mood.shown = smooth((CUT - elapsed) / 150)
    }
    switch (phase.name) {
      case 'handover':
        // Ekran należy już do następnego gracza, ale ten dopiero siada.
        mood.shown = 0
        break
      case 'turnIntro':
        if (!phase.awake) mood.shown = smooth((elapsed - 350) / 900)
        break
      case 'portalIn':
        mood.warp = smooth((elapsed - 260) / 600)
        break
      case 'portalOut':
        mood.warp = 1 - smooth((elapsed - 80) / 700)
        break
      case 'event': {
        if (!phase.boss) break
        // W chwili skoku obraz zalewa czerwień.
        const since = elapsed - BOSS.leaps
        // Na chwilę przed skokiem gaśnie wszystko.
        if (since > -300 && since < 0) mood.shown = this.stillness.matches ? 0.35 : smooth((-since - 240) / 60)
        if (since > 0) {
          mood.red = 1.1 * Math.exp(-since / 420)
          mood.violet = 0.5 * Math.exp(-since / 800)
        }
        break
      }
      case 'foeHit':
        if (phase.face > 0) mood.red = fading(900) * (0.75 + phase.face * 0.35)
        break
      case 'spellHit':
        mood.violet = 0.8 * fading(1100)
        break
      case 'curseStrike':
        mood.violet = 0.7 * fading(DURATION.curseStrike)
        break
      case 'curseBite':
        mood.violet = 1.1 * fading(DURATION.curseBite)
        mood.red = 0.7 * fading(900)
        break
      case 'batFlight':
        // Mrugnięcie zakrywa chwilę, w której kamera wychodzi z ciała.
        mood.shown = smooth(Math.abs(elapsed - MORPH.out) / 260)
        mood.red = 0.35 * smooth(elapsed / DURATION.batMorph)
        break
      case 'nail': {
        const { since, rewind } = nailMove(phase, elapsed)
        if (since >= 0) mood.red = Math.exp(-since / 320) * (phase.through ? 1.3 : 0.6)
        if (rewind > 0) {
          mood.violet = 0.45 * Math.sin(rewind * Math.PI)
          mood.warp = 0.3 * Math.sin(rewind * Math.PI)
          mood.blur = 0.006 * Math.sin(rewind * Math.PI) * front.height
        }
        break
      }
      case 'morph': {
        // Krew tętni w oczach, a mrugnięcie zakrywa chwilę, w której kamera wychodzi z ciała.
        const { out, back } = TURNING[phase.into]
        mood.shown = smooth(Math.abs(elapsed - out) / 260)
        mood.red = elapsed < back ? 0.45 + 0.3 * Math.max(0, Math.sin(elapsed * 0.012)) : mix(0.45, mood.red, smooth((elapsed - back) / 700))
        break
      }
      case 'pounce':
        mood.red = 0.3 + 0.15 * Math.sin((elapsed / DURATION.pounceStep) * Math.PI)
        break
      case 'maul':
        mood.red = Math.max(0.3, ...MAUL.hits.map((at) => (elapsed < at ? 0 : Math.exp(-(elapsed - at) / 260))))
        break
      case 'batLand':
        mood.red = 0.35 * fading(700)
        break
      case 'dodgeResult':
        if (phase.outcome !== 'dodged') mood.red = 0.45
        break
      case 'scareWarning': {
        // Mrok wlewa się na ekran z tej strony, z której nadchodzi zjawa.
        const angle = turnBetween(camera.yaw, phase.from * QUARTER)
        const grow = smooth(elapsed / phase.ms) * (0.85 + Math.sin(elapsed * 0.012) * 0.15)
        mood.lurk = [Math.sin(angle), Math.max(0, -Math.cos(angle)), grow]
        this.scareSide = angle < 0 ? -1 : 1
        break
      }
      case 'scareLeap':
        mood.violet = 0.7
        break
      case 'scareHit':
        mood.violet = 1.1 * fading(1400)
        mood.red = 0.9 * fading(900)
        break
      case 'scareGone':
        mood.violet = 0.7 * fading(900)
        break
      case 'retreat':
        mood.red = 0.9
        break
      case 'fall':
        mood.red = 0.9 * fading(DURATION.fall)
        break
    }
    return mood
  }

  // ---------- Co widać i co świeci ----------

  /** Oczy, którymi teraz patrzy człowiek; w podglądzie – te, które prowadzą grę. */
  private get eyes(): Camera {
    return this.mode === 'body' ? this.body : this.camera
  }

  /** Kogo widać z zewnątrz: każdego oprócz tego, czyimi oczami patrzymy. */
  private castOf(state: GameState, elapsed: number, time: number): Actor[] {
    const { mode, camera } = this
    const cast: Actor[] = []
    if (mode !== 'body') {
      for (const { index, pose } of camera.others) {
        const player = state.players[index]
        const body = bystanderPose(state, index, elapsed)
        const flame = givesLight(player) && !(body && body.limp + body.brace > 0.6) ? 1 : 0
        cast.push({ index, player, cell: player.cell, pose, active: false, act: null, body, flame })
      }
    }
    if (mode !== 'eyes') {
      const player = currentPlayer(state)
      const { x, y } = camera.self
      const act = actOf(state, elapsed, camera.steps)
      const body = act.pose
      const lit = !player.downed && !isFencing(player) && !(body && (body.limp + body.brace > 0.6 || body.flip !== 0 || body.tumble !== 0))
      const pose = { ...camera.self, yaw: camera.yaw }
      cast.push({ index: state.current, player, cell: { x: Math.round(x), y: Math.round(y) }, pose, active: true, act, body, flame: lit ? flameLevel(state, elapsed, time) : 0 })
    }
    return cast
  }

  private collect(state: GameState, own: GameState | null, elapsed: number, time: number, flame: number): VisibleTile[] {
    const { phase, tiles } = state
    const { cast, mode, eye } = this
    const { to: goal } = journeyOf(state, elapsed)
    const spot = { x: Math.round(eye.x), y: Math.round(eye.y) }
    const { from, to } = mode === 'eyes' ? journeyOf(state, elapsed) : { from: spot, to: spot }
    const lamps = cast.filter((actor) => actor.flame > 0.01)
    const awake = portalsAwake(tiles)
    const magic = magicOf(state, elapsed)
    const glows = (tile: Tile) => tile.lit || (magic !== null && inGlow(magic.cell, tile)) || (awake && tile.portal !== null) || lamps.some(({ cell }) => sameCell(cell, tile))
    const before = inSight(tiles, from, glows)
    const after = sameCell(from, to) ? before : inSight(tiles, to, glows)
    const progress =
      phase.name === 'walk' ? walkProgress(phase, elapsed) : phase.name === 'crawl' ? crawlProgress(elapsed) : phase.name === 'batFlight' ? clamp01((flown(phase, elapsed) % 1) * 2) : smooth(elapsed / (phase.name === 'pounce' ? DURATION.pounceStep : DURATION.retreatStep))

    const near: Light[] = flame > 0.01 && own && mode !== 'ride' ? [this.candle(own, elapsed, time, flame)] : []
    // Latające oko samo słabo świeci, żeby i w zupełnej ciemności było widać, kogo ogląda.
    if (!own || mode === 'ride') near.push({ x: eye.x, y: eye.y, h: eye.h, power: lamps.some(({ active }) => active) ? 0.8 : 1.5, core: 0.5, reach: 1.9, shadows: null, warmth: -0.25 })
    /** Płytka, przed którą macha Papug: dopóki nic z niej nie wyszło, kryje ją mrok. */
    const hidden = phase.name === 'scout' ? cellKey(phase.target) : null
    if (hidden) for (const keys of [before, after]) keys.delete(hidden)
    const dim = 1 - 0.9 * gloomOf(phase, elapsed)
    const den = zeberTile(state)
    return [...new Set([...before, ...after])].slice(0, DATA.maxTiles).map((key) => {
      const tile = tiles[key]
      const geometry = geometryOf(tiles, tile)
      const fresh = phase.name === 'walk' && phase.placed && sameCell(phase.to, tile)
      const lights = [...near]
      // Światło odbite od ścian czuć tylko tam, gdzie naprawdę płoną pochodnie.
      const enchanted = magic !== null && inGlow(magic.cell, tile)
      const ambient = tile.lit ? 0.07 : enchanted ? 0.08 * magic.level : 0
      const firesOf = (source: Tile) => {
        const { torches, portal } = geometryOf(tiles, source)
        if (magic && inGlow(magic.cell, source)) {
          const { x, y } = source
          const power = (source.kind === 'chamber' ? 2.7 : 1.7) * (0.9 + wave(time * 2.4, x * 7 + y * 13) * 0.2) * magic.level
          lights.push({ x, y, h: WISP_HEIGHT, power, core: 0.12, reach: 1.3, shadows: shadowsFrom(tiles, source, x, y), warmth: -0.8 })
        }
        if (portal && awake) {
          const x = (portal.ax + portal.bx) / 2 + portal.nx * 0.12
          const y = (portal.ay + portal.by) / 2 + portal.ny * 0.12
          const power = 1.15 + wave(time * 3, portal.seed) * 0.35
          lights.push({ x, y, h: 0.24, power, core: 0.06, reach: 1.15, shadows: shadowsFrom(tiles, source, x, y), warmth: -1 })
        }
        if (!source.lit) return
        const power = (source.kind === 'chamber' ? 1.5 : 0.8) / Math.sqrt(torches.length || 1)
        for (const torch of torches) {
          const fire = flameOf(torch)
          lights.push({
            ...fire,
            power: power * (0.86 + wave(time * 7, torch.seed) * 0.28),
            core: 0.06,
            reach: TORCH_REACH,
            shadows: shadowsFrom(tiles, source, fire.x, fire.y),
            warmth: 1,
          })
        }
      }
      firesOf(tile)
      const shades: Shade[] = []
      for (const { cell, pose, active, flame: burning } of lamps) {
        for (const source of [tile, ...geometry.doors.map((door) => neighbour(tile, door.dir))]) {
          if (!sameCell(source, cell)) continue
          // Cień liczymy od nowa dla każdego miejsca, więc w ruchu światło idzie małymi krokami.
          const x = Math.round(pose.x * 50) / 50
          const y = Math.round(pose.y * 50) / 50
          const shadows = shadowsFrom(tiles, source, x, y)
          lights.push({ x, y, h: 0.26, power: (active ? 1.25 : 0.8) * burning + wave(time * 6, 5) * 0.2, core: active ? 0.12 : 0.05, reach: active ? 1.9 : TORCH_REACH, shadows, warmth: active ? 0.6 : 1 })
        }
      }
      const flare = flareOf(phase, elapsed)
      if (isStart(tile)) {
        // Krąg na chwilę rozbłyska czerwonym ogniem.
        if (flare > 0 && sameCell(goal, tile)) {
          lights.push({ x: 0, y: 0, h: 0.07, power: flare * (1.1 + wave(time * 9, 8) * 0.5), core: 0.05, reach: 1, shadows: null, warmth: 0.35 })
        }
      } else if (tile.healing) {
        lights.push({ x: tile.x, y: tile.y, h: 0.24, power: (0.55 + wave(time * 2, 9) * 0.2) * (tile.lit ? 1 : 0.25) + flare, core: 0.05, reach: 0.9, shadows: null, warmth: -0.35 })
      }
      const veils: Door[] = []
      for (const door of geometry.doors) {
        const cell = neighbour(tile, door.dir)
        const passage = passageAt(tiles, tile, door.dir)
        if (passage === 'dark') veils.push(door)
        if (passage !== 'open') continue
        if (hidden === cellKey(cell)) {
          veils.push(door)
          continue
        }
        // Nowa płytka wyłania się z mroku dopiero za progiem.
        if (phase.name === 'walk' && phase.placed && !this.camera.passed && sameCell(cell, phase.to)) {
          veils.push(door)
          continue
        }
        const next = tileAt(tiles, cell)!
        firesOf(next)
        if (!before.has(cellKey(cell)) && !after.has(cellKey(cell))) veils.push(door)
      }
      if (tile.monster || (sameCell(tile, goal) && phase.name === 'foeDead')) shades.push({ x: tile.x + Math.sin(this.camera.front) * 0.1, y: tile.y - Math.cos(this.camera.front) * 0.1, r: 0.2 })
      if (tile.chest || (tile.healing && !isStart(tile))) shades.push({ x: tile.x, y: tile.y, r: 0.19 })
      for (const { cell, pose, act } of cast) if (sameCell(cell, tile) && (act?.solid ?? 1) > 0.5) shades.push({ x: pose.x, y: pose.y, r: 0.13 })
      let reveal = 1
      if (fresh || (phase.name === 'walk' && phase.breach && !before.has(key))) reveal = this.camera.passed ? 1 : 0
      else if (!before.has(key)) reveal = progress
      else if (phase.name === 'lure' && sameCell(phase.target, tile)) reveal = smooth(elapsed / 620)
      let shade = dim
      if (den && Math.abs(den.x - tile.x) + Math.abs(den.y - tile.y) <= 1) {
        // Przy Zeberze światła przygasają i co chwila mrugają.
        const close = sameCell(den, tile) ? 1 : 0.6
        shade *= 1 - close * (0.3 + 0.3 * wave(time * 11, 21) + (hash2(Math.floor(time * 9), 22) < 0.07 ? 0.35 : 0))
      }
      if (shade < 1) for (let i = 0; i < lights.length; i++) lights[i] = { ...lights[i], power: lights[i].power * shade }
      if (dim < 1 && sameCell(tile, currentPlayer(state).cell)) {
        // Jedno chwiejne światło nad walczącymi.
        const { self } = this.camera
        lights.push({ x: tile.x * 0.75 + self.x * 0.25, y: tile.y * 0.75 + self.y * 0.25, h: CEILING[tile.kind] - 0.12, power: (1 - dim) * (1.05 + wave(time * 9, 23) * 0.3), core: 0.09, reach: 1, shadows: null, warmth: 0.45 })
      }
      return { tile, geometry, lights, ambient: ambient * dim, reveal, veils, shades, awake: awake && tile.portal !== null, magic: enchanted ? magic.level : 0 }
    })
  }

  /** Świeca w dłoni: drży, przygasa na widok potwora i ze strachu. */
  private candle(state: GameState, elapsed: number, time: number, flame: number): Light {
    const { phase } = state
    const { eye } = this
    let power = 1.75 + wave(time * 6, 1) * 0.33 - this.dread * (0.33 + wave(time * 13, 2) * 0.33)
    if (phase.name === 'scareWarning' || phase.name === 'scareLeap') power *= 0.45 + wave(time * 16, 3) * 0.4
    if (phase.name === 'event' && phase.boss) {
      // Przed bossem świeca prawie gaśnie i migocze aż do skoku.
      power *= elapsed < BOSS.leaps ? 0.16 + 0.3 * smooth((elapsed - BOSS.shuts) / 700) * (0.6 + wave(time * 15, 3) * 0.6) : 1
    } else if (phase.name === 'event' && phase.event === 'monster') power *= 0.35 + 0.65 * smooth((elapsed - 350) / 400)
    if (currentPlayer(state).downed) power *= 0.34
    return {
      x: eye.x + eye.fx * 0.1 - eye.fy * 0.07,
      y: eye.y + eye.fy * 0.1 + eye.fx * 0.07,
      h: eye.h + (wave(time * 5, 4) - 0.5) * 0.02,
      power: power * flame,
      // Szeroki rdzeń: mur tuż przy świecy nie robi się jaskrawy, a dalej jest tak samo jasno.
      core: 0.3,
      reach: CANDLE_REACH,
      shadows: null,
      warmth: 0.35,
    }
  }

  private halos(tiles: readonly VisibleTile[], state: GameState, own: GameState | null, elapsed: number, time: number, flame: number): Halo[] {
    const { eye, rays, view, front } = this
    const out: Halo[] = []
    // Własna świeca jest tuż przy oku, więc jej poświata to stałe miejsce na ekranie.
    if (own && flame > 0.01 && !currentPlayer(own).downed && bodyAt(own, elapsed) !== 'bestia' && insight(own.phase, elapsed) === 1 && !isIntro(own.phase) && own.phase.name !== 'wake' && own.phase.name !== 'rise' && !isWinged(own.phase, elapsed)) {
      const { x, y } = this.candleSpot()
      out.push({ x, y: y - 41 * (front.height / HAND_UNITS), radius: front.height * 0.42, power: (0.34 + wave(time * 6, 1) * 0.1) * flame })
    }
    const glow = (x: number, y: number, h: number, size: number, power: number) => {
      const z = rays.depthOf(x, y)
      if (z < 0.08) return
      const sx = eye.center + (eye.focal * rays.sideOf(x, y)) / z
      const sy = eye.horizon + (eye.focal * (eye.h - h)) / z
      if (view.isOpen(Math.floor(sx), Math.floor(sy), z - 0.09)) out.push({ x: sx, y: sy, radius: (size * eye.focal) / z, power })
    }
    for (const { tile, geometry, reveal, awake, magic } of tiles) {
      if (magic > 0 && reveal > 0.7) glow(tile.x, tile.y, WISP_HEIGHT, 0.3, -0.36 * magic)
      if (reveal > 0.7) {
        for (const torch of geometry.torches) glow(torch.x, torch.y, torch.height + 0.13, 0.34, 0.5 + wave(time * 7, torch.seed) * 0.16)
        const { portal } = geometry
        if (portal && awake && rays.isFacing(portal)) {
          glow((portal.ax + portal.bx) / 2 + portal.nx * 0.1, (portal.ay + portal.by) / 2 + portal.ny * 0.1, 0.25, 0.46, -0.42 - wave(time * 3, portal.seed) * 0.16)
        }
      }
      // Kamienie na szatach Szamanki żarzą się nawet wtedy, gdy jej świeca zgasła.
      if (state.phase.name === 'title') continue
      for (const { player, cell, pose, act, flame: burning } of this.cast) {
        if (!sameCell(cell, tile)) continue
        const solid = act?.solid ?? 1
        if (player.hero === 'szamanka' && solid > 0.5) glow(pose.x, pose.y, player.downed ? 0.05 : 0.13, 0.2, 0.2)
        if (solid <= 0.5) {
          if (state.phase.name === 'batFlight') glow(pose.x, pose.y, EYE, 0.3, 0.35)
        } else if (burning > 0.01 && (act?.body ?? bodyOf(player)) !== 'bestia') {
          const { x, y, h } = candleOf(pose)
          glow(x, y, h + (act?.lift ?? 0) + 0.02, 0.24, 0.45 * burning)
        }
      }
    }
    return out
  }

  /** Gdzie na ekranie jest dłoń ze świecą, gdy gracz stoi spokojnie. */
  private candleSpot(): { x: number; y: number } {
    const { width, height } = this.front
    return { x: width * 0.5 + Math.min(width * 0.27, height * 0.56), y: height - 6 * (height / HAND_UNITS) }
  }

  /** Jak mocno aura z pobliskiego przejścia kryje punkt (0–1). */
  private auraAt(visible: VisibleTile, x: number, y: number): number {
    let most = 0
    for (const { border } of visible.veils) {
      const d = Math.hypot(x - (border.ax + border.bx) / 2, y - (border.ay + border.by) / 2)
      most = Math.max(most, clamp01(1.25 - d / 0.3))
    }
    return most * 0.85
  }

  // ---------- Obiekty ----------

  /** Obiekty rysujemy od najdalszego, żeby bliższe je zasłaniały. */
  private drawObjects(state: GameState, own: GameState | null, tiles: readonly VisibleTile[], elapsed: number, time: number): void {
    const { view, eye, rays, mode } = this
    const queue: Queue = []

    const add: Add = (visible, x, y, height, unit, draw, { glow = 0, bias = 0.03 } = {}) => {
      const z = rays.depthOf(x, y)
      if (z < 0.1) return
      const options: BrushOptions = {
        x: eye.center + (eye.focal * rays.sideOf(x, y)) / z,
        y: eye.horizon + (eye.focal * (eye.h - height)) / z,
        scale: (eye.focal / z) * unit,
        seed: 11,
        light: clamp01(Math.max(glow, rays.glowAt(visible, x, y, height + 0.1) * 1.9)) * (glow === 1 ? 1 : 1 - this.auraAt(visible, x, y) * 0.8),
        visible: (px, py) => view.isOpen(px, py, z - bias),
      }
      queue.push({ z, draw: () => draw(options) })
    }

    const { phase } = state
    const { from: here } = journeyOf(state, elapsed)
    const spot = mode === 'eyes' ? journeyOf(state, elapsed).to : { x: Math.round(eye.x), y: Math.round(eye.y) }

    for (const visible of tiles) {
      const { tile, geometry } = visible
      const active = sameCell(tile, here)

      if (visible.reveal > 0.7) {
        for (const torch of geometry.torches) {
          add(visible, torch.x, torch.y, torch.height, 0.0125, (o) => drawTorch(view, o, time, torch.seed), { glow: 1, bias: 0.08 })
        }
      }
      if (visible.reveal === 1) {
        for (const stone of geometry.stones) {
          add(visible, stone.x, stone.y, stone.height, stone.size, (o) => drawStone(view, o, stone.seed), { bias: 0.04 })
        }
        for (const item of geometry.props) this.addProp(add, visible, item, time)
      }
      if (tile.chest) this.addChest(add, visible, phase, active, elapsed, time)
      this.addItems(add, visible, phase, active, elapsed, time)
      this.addBlood(state, queue, visible, active, elapsed)
      const foe = tile.monster ?? (active && phase.name === 'foeDead' ? { kind: phase.kind, hp: 0 } : null)
      if (foe) this.addMonster(add, visible, foe, state, active, phase.name === 'playerHit' ? damageOf(currentPlayer(state), phase) : 0, elapsed, time)
      if (active && foe?.kind === 'zeber' && (isCombat(phase) || phase.name === 'foeDead')) this.addGates(visible, queue, gateOf(phase, elapsed), time)
      if (active && (phase.name === 'trophy' || (phase.name === 'foeDead' && phase.kind === 'zeber'))) this.addHoard(add, visible, phase, elapsed, time)
      if (isStart(tile)) this.addEmbers(state, own, visible, queue, elapsed, time)
      else if (tile.healing) this.addFountain(add, visible, queue, phase, elapsed, time)
      if (geometry.portal && visible.awake) this.addRift(queue, geometry.portal, time)
      if (visible.magic > 0 && visible.reveal > 0.7) this.addWisps(queue, visible, time)

      // Na ekranie tytułowym pozostali gracze staliby za napisami.
      if (phase.name !== 'title') for (const actor of this.cast) {
        if (!sameCell(actor.cell, tile)) continue
        this.addActor(add, visible, actor, sameCell(tile, spot), phase, elapsed, time)
        if (isHotseat(state) && !actor.active && !isIntro(phase)) this.addTag(add, visible, actor, time)
      }
      // Przy jednym komputerze wszyscy patrzą na ten sam ekran, więc oko lata tylko w grze z botem.
      if (mode === 'eyes' && state.bot !== null && !isIntro(phase) && sameCell(tile, { x: Math.round(this.drone.x), y: Math.round(this.drone.y) })) this.addDrone(add, visible, time)
    }
    const seen = own ?? state
    if (!isIntro(phase)) for (const dir of breachesOf(seen)) this.addBreach(seen, queue, tiles, dir, elapsed, time)
    if (mode === 'eyes' && ((phase.name === 'explore' && state.movesLeft > 0) || canCrawl(state))) this.addWay(state, queue, time)
    if (!isIntro(phase)) this.addTrails(state, queue, tiles, time)
    if (own && !isCombat(own.phase) && !isIntro(phase)) {
      this.addVisions(add, tiles, time)
      this.addOmens(add, tiles, own, time)
    }
    if (mode !== 'eyes') this.addScare(add, tiles, phase, elapsed, time)

    queue.sort((a, b) => b.z - a.z)
    for (const object of queue) object.draw()
  }

  private addActor(add: Add, visible: VisibleTile, { index, player, pose, act, body, active, flame }: Actor, close: boolean, phase: Phase, elapsed: number, time: number): void {
    const { view, eye } = this
    const solid = act?.solid ?? 1
    if (solid <= 0) return
    const { ahead, side, lift, turn, stretch, hurt } = act ?? { ahead: 0, side: 0, lift: 0, turn: 0, stretch: [1, 1] as const, hurt: false }
    const [fx, fy] = [Math.sin(pose.yaw), -Math.cos(pose.yaw)]
    let x = pose.x + fx * ahead - fy * side
    let y = pose.y + fy * ahead + fx * side
    let h = lift
    const host = active && phase.name === 'perch' ? this.cast.find((other) => other.index === phase.host) : undefined
    if (host) {
      // Papużka siedzi na ramieniu gospodarza, a potem zeskakuje na swoje miejsce.
      const t = smooth((elapsed - PERCH.hops) / (PERCH.lands - PERCH.hops))
      const [hx, hy] = [-Math.cos(host.pose.yaw) * 9 * FIGURE_UNIT, -Math.sin(host.pose.yaw) * 9 * FIGURE_UNIT]
      x = mix(host.pose.x + hx, x, t)
      y = mix(host.pose.y + hy, y, t)
      h = mix((host.player.downed ? 15 : 69) * FIGURE_UNIT, lift, t) + Math.sin(t * Math.PI) * 0.07
    }
    // Kto czeka na swoją turę, odwraca głowę w stronę patrzącego, a w podglądzie – w stronę tego, kto gra.
    const target = this.mode === 'watch' || this.mode === 'ride' ? this.camera.self : eye
    const gaze = active ? 0 : Math.max(-1.05, Math.min(1.05, turnBetween(pose.yaw, bearingTo({ x, y }, target))))
    const { downed, wounds } = player
    const hero = act?.body ?? bodyOf(player)
    const blade = act?.blade ?? null
    const fencing = isFencing(player)
    const figure = {
      hero,
      look: PLAYER_LOOKS[index],
      stance: act?.stance ?? (downed ? 'lying' : 'idle'),
      pose: body,
      candle: hero !== 'bestia' && !act?.rite && !act?.wild && (active || body ? flame > 0.05 : player.candle),
      fencing,
      gaze,
      stride: act?.stride ?? 0,
      wounds,
      wild: act?.wild ?? 0,
      rite: act?.rite ?? null,
      blade: fencing && blade ? { ...blade, kind: 'sword' as const } : blade,
      ...(hero === 'papug' && { carried: wieldedBy(player), aim: act?.aim, kick: act?.kick, flap: act?.flap }),
    } as const
    const unit = FIGURE_UNIT * (act?.size ?? 1)
    // Kto stoi tuż obok, tego widać nawet w zupełnej ciemności.
    const glow = Math.max(flame > 0.01 ? 0.85 : 0.12, close ? (active ? 1 : 0.45) : 0)
    add(visible, x, y, 0, FIGURE_UNIT, ({ light }) => drawFigure(view, eye, { x, y, h, facing: pose.yaw + (act?.twist ?? 0), unit, turn, stretch }, figure, time, { light, solid, hurt, visible: this.seen }), { glow })
  }

  /** Kolor gracza nad jego głową: przy jednym komputerze każdy musi od razu wiedzieć, kto jest kim. */
  private addTag(add: Add, visible: VisibleTile, { index, pose, player, act }: Actor, time: number): void {
    const height = (player.downed ? 40 : 108) * FIGURE_UNIT + (act?.lift ?? 0) + Math.sin(time * 2.4 + index) * 0.004
    add(visible, pose.x, pose.y, height, FIGURE_UNIT, (o) => drawTag(this.view, o, PLAYER_LOOKS[index]), { glow: 1 })
  }

  /** Latające oko, którym ktoś podgląda gracza w jego turze. */
  private addDrone(add: Add, visible: VisibleTile, time: number): void {
    const { view, eye, drone } = this
    const look = PLAYER_LOOKS[this.owner === 0 ? 1 : 0]
    const { x, y, yaw, pitch } = drone
    const h = drone.h + Math.sin(time * 2.1) * 0.012
    add(visible, x, y, h, EYE_UNIT, ({ light }) => drawFlyingEye(view, eye, { x, y, h, facing: yaw, unit: EYE_UNIT }, look, pitch, time, { light, visible: this.seen }), { glow: 0.8, bias: 0.06 })
  }

  /** Zjawa, która rzuca się na oglądanego gracza: z boku widać wysoki cień. */
  private addScare(add: Add, tiles: readonly VisibleTile[], phase: Phase, elapsed: number, time: number): void {
    const { view, camera } = this
    if (phase.name !== 'scareLeap' && phase.name !== 'scareHit') return
    const { x, y } = camera.self
    const visible = tiles.find(({ tile }) => sameCell(tile, { x: Math.round(x), y: Math.round(y) }))
    if (!visible) return
    const t = clamp01(elapsed / DURATION[phase.name])
    const into = vectorOf(phase.from)
    const away = phase.name === 'scareLeap' ? 0.3 - 0.12 * smooth(t) : 0.18
    const presence = phase.name === 'scareLeap' ? Math.min(1, t * 5) : 1 - t
    add(visible, x + into.x * away, y + into.y * away, 0, 0.42 / WATCHER_HEIGHT, (o) => drawWatcher(view, o, { presence, seed: 1, t }, time), { glow: 1 })
  }

  /**
   * Wyrwa w murze, przez którą przeniknie Czarna dama. Rozwiera się, gdy do niej podchodzi, a bez
   * ruchów i w walce zostają z niej same pęknięcia.
   */
  private addBreach(state: GameState, queue: Queue, tiles: readonly VisibleTile[], dir: Dir, elapsed: number, time: number): void {
    const { eye, rays, view } = this
    const { phase } = state
    const { cell } = currentPlayer(state)
    const visible = tiles.find(({ tile }) => sameCell(tile, cell))
    if (!visible) return
    const { tile } = visible
    const into = vectorOf(dir)
    const along = { x: -into.y, y: into.x }
    // W korytarzu obok środka ściany może wisieć pochodnia.
    const aside = tile.kind === 'corridor' && tile.lit && !tile.exits[dir] ? -0.04 : 0
    const far = wallAt(state.tiles, tile, dir) - 0.004
    const middle = { x: tile.x + into.x * far + along.x * aside, y: tile.y + into.y * far + along.y * aside }
    if ((middle.x - eye.x) * into.x + (middle.y - eye.y) * into.y < 0.02) return
    const crossing = phase.name === 'walk'
    if (crossing && phase.dir !== dir && phase.breach) return
    const closed = isCombat(phase) || (phase.name === 'explore' && state.movesLeft === 0)
    // Wyrwa rozwiera się przed duchem, a nie przed tym, kto na niego patrzy.
    const near = distance(this.mode === 'watch' || this.mode === 'ride' ? this.camera.self : eye, middle)
    const open = closed ? 0.1 : crossing && phase.breach ? 1.02 + smooth(elapsed / 400) * 0.2 : mix(0.66, 1.02, smooth((0.7 - near) / 0.4)) + Math.sin(time * 2.3 + dir) * 0.025
    const light = clamp01(Math.max(0.16, rays.glowAt(visible, middle.x - into.x * 0.05, middle.y - into.y * 0.05, 0.2) * 1.5))
    const seed = Math.floor(hash2(tile.x * 31 + dir, tile.y * 57 + 3) * 1000)
    const beyond = tileAt(state.tiles, neighbour(cell, dir))!
    queue.push({
      // Zakrywa kamienie zawału i łańcuchy na ścianie, ale nie to, co leży przed nią.
      z: Math.max(0.03, rays.depthOf(middle.x, middle.y) - (tile.exits[dir] ? 0.09 : 0.02)),
      draw: () => drawBreach(view, eye, { middle, into, along, open, light, warm: beyond.lit, seed }, time, (x, y, z) => view.isOpen(x, y, z - 0.012)),
    })
    if (closed) return
    this.addMotes(
      queue,
      middle,
      9,
      0.4,
      time,
      (i, luck, age) => {
        const side = (luck - 0.5) * 0.24
        const ahead = 0.015 + hash2(i, 97) * 0.05
        return [middle.x - into.x * ahead + along.x * side, middle.y - into.y * ahead + along.y * side, (0.3 + hash2(i, 98) * 0.05) * (1 - age * age)]
      },
      DUST_MOTES,
    )
  }

  /** Pasy krwi, które widzi tylko bestia: do rannego gracza jasny i szeroki, do potworów ciemniejsze. Świeża krew płynie w stronę ofiary. */
  private addTrails(state: GameState, queue: Queue, tiles: readonly VisibleTile[], time: number): void {
    const { eye, rays, view } = this
    const { trails, chosen } = trailsOf(state)
    const shown = new Set(tiles.filter(({ reveal }) => reveal > 0.7).map(({ tile }) => cellKey(tile)))
    const spot = (x: number, y: number): readonly [number, number] | null => {
      const z = rays.depthOf(x, y)
      return z < 0.09 ? null : [eye.center + (eye.focal * rays.sideOf(x, y)) / z, -(eye.horizon + (eye.focal * eye.h) / z)]
    }
    // Wybrany pas leży na wierzchu.
    const order = trails.map((_, i) => i).toSorted((a, b) => Number(a === chosen) - Number(b === chosen))
    for (const index of order) {
      const { path, victim } = trails[index]
      const aside = trails.length > 1 ? ((index % 5) - Math.min(4, trails.length - 1) / 2) * 0.055 : 0
      const strong = index === chosen || (chosen < 0 && victim !== null)
      const ramp = TRAIL_INK[victim === null ? 'monster' : 'hero']
      for (let step = 0; step < path.length - 1; step++) {
        const [a, b] = [path[step], path[step + 1]]
        if (!shown.has(cellKey(a)) && !shown.has(cellKey(b))) continue
        const [dx, dy] = [b.x - a.x, b.y - a.y]
        for (let i = 0; i < TRAIL_DROPS; i++) {
          const along = (i + 0.5) / TRAIL_DROPS
          const seed = step * TRAIL_DROPS + i
          if (!shown.has(cellKey(along < 0.5 ? a : b))) continue
          const side = aside + (hash2(seed, 81 + index) - 0.5) * 0.045
          const x = a.x + dx * along - dy * side
          const y = a.y + dy * along + dx * side
          const depth = rays.depthOf(x, y)
          if (depth < 0.1 || depth > 4) continue
          const flow = fract((step + along) * 0.55 - time * 0.75)
          const bright = Math.max(strong ? 0.45 : 0.08, 1 - flow * 2.6)
          const size = (strong ? 0.034 : 0.021) * (0.65 + hash2(seed, 82) * 0.7) * (0.85 + bright * 0.35)
          const corners = Array.from({ length: 7 }, (_, k) => {
            const angle = k * 0.898
            const far = size * (0.7 + hash2(seed * 7 + k, 83) * 0.6)
            const [u, v] = [Math.cos(angle) * far * 1.9, Math.sin(angle) * far]
            return spot(x + dx * u - dy * v, y + dy * u + dx * v)
          })
          if (!corners.every((corner) => corner !== null)) continue
          queue.push({
            z: depth + 0.25,
            draw: () => {
              const brush = new Brush(view, { x: 0, y: 0, scale: 1, seed: 19 + seed, visible: (px, py) => view.isOpen(px, py, depth - 0.12) })
              brush.poly(corners, bright > 0.72 ? ramp.fresh : bright > 0.3 ? ramp.wet : ramp.dry, 0.3)
            },
          })
        }
      }
    }
  }

  /** Strzałka na podłodze przed przejściem, na które patrzy gracz. */
  private addWay(state: GameState, queue: Queue, time: number): void {
    const { eye, rays, view } = this
    const { cell, dir } = currentPlayer(state)
    const passage = passageAt(state.tiles, cell, dir)
    const portal = currentTile(state).portal === dir
    const kind = passage === 'dark' || passage === 'open' ? passage : portal && portalsAwake(state.tiles) ? 'portal' : null
    // Czołgać się można tylko po odkrytych polach.
    if (!kind || (kind !== 'open' && canCrawl(state))) return
    const { x: fx, y: fy } = vectorOf(dir)
    // Pod nogami strzałki nie widać, więc kto stoi już przy odkrytym przejściu, widzi ją za progiem.
    const near = distance(eye, { x: cell.x + fx * 0.34, y: cell.y + fy * 0.34 }) < 0.24
    if (near && passage !== 'open') return
    const far = (near ? 0.92 : 0.34) + Math.sin(time * 3.2) * 0.012
    const point = (along: number, side: number): readonly [number, number] | null => {
      const x = cell.x + fx * (far + along) - fy * side
      const y = cell.y + fy * (far + along) + fx * side
      const z = rays.depthOf(x, y)
      return z < 0.08 ? null : [eye.center + (eye.focal * rays.sideOf(x, y)) / z, -(eye.horizon + (eye.focal * eye.h) / z)]
    }
    const depth = rays.depthOf(cell.x + fx * far, cell.y + fy * far)
    queue.push({
      z: depth + 0.2,
      draw: () => {
        const brush = new Brush(view, { x: 0, y: 0, scale: 1, seed: 17, visible: (px, py) => view.isOpen(px, py, depth - 0.12) })
        for (const s of [-1, 1]) {
          const corners = [point(0.08, 0), point(-0.06, s * 0.08), point(-0.025, 0)]
          if (corners.every((corner) => corner !== null)) brush.poly(corners, WAY_INK[kind], 0.3)
        }
      },
    })
  }

  private addProp(add: Add, visible: VisibleTile, { kind, x, y, height, seed }: Prop, time: number): void {
    add(visible, x, y, height, PROP_UNIT, (o) => drawProp(this.view, { ...o, seed }, kind, seed, time), { bias: 0.07 })
  }

  private addChest(add: Add, visible: VisibleTile, phase: Phase, active: boolean, elapsed: number, time: number): void {
    const { tile } = visible
    const { view, front } = this
    const opening = active && phase.name === 'chestOpen'
    const open = opening ? smooth(elapsed / 550) : 0
    // Pusta skrzynia rozsypuje się w pył.
    const left = DURATION.chestOpen - elapsed
    const solid = opening ? clamp01(left / 750) : active && phase.name === 'event' ? smooth(elapsed / 800) : 1
    add(visible, tile.x, tile.y, 0, 0.25 / CHEST_WIDTH, (o) => {
      const light = Math.max(o.light!, active ? 0.5 + 0.25 * (1 - this.night) : 0)
      drawChest(view, { ...o, light, solid }, open, time)
      if (active && tile.chest === 'closed') this.addHotspot('chest', o, CHEST_WIDTH / 2, 28)
      if (!opening) return
      const size = o.scale * 1.3
      drawBurst(view, o.x, o.y - 18 * o.scale, elapsed / 1100, 77, {
        count: 130,
        reach: front.height * 0.42,
        fall: front.height * 0.2,
        colors: [C.yellow, C.orange, C.white, C.yellow, C.gold],
        size,
      })
      drawBurst(view, o.x, o.y - 12 * o.scale, (750 - left) / 800, 78, {
        count: 170,
        reach: front.height * 0.26,
        fall: front.height * -0.12,
        colors: [C.brown, C.brownDark, C.greyDark, C.brownLight, C.night],
        size: size * 1.2,
      })
    })
  }

  private addItems(add: Add, visible: VisibleTile, phase: Phase, active: boolean, elapsed: number, time: number): void {
    const { tile } = visible
    const { view } = this
    const [fx, fy] = this.mode === 'eyes' ? [this.eye.fx, this.eye.fy] : [Math.sin(this.camera.front), -Math.cos(this.camera.front)]
    const last = tile.items.length - 1
    const picked = active && phase.name === 'pickup' ? tile.items.indexOf(phase.item) : -1
    tile.items.forEach((item, index) => {
      if (index === picked && elapsed > PICKUP.grab) return
      const { tiles, width } = ITEM_SIZE[item]
      const unit = tiles / width
      const [sideways, deeper] = ITEM_SPOTS[index % ITEM_SPOTS.length]
      const x = tile.x + sideways
      const y = tile.y + deeper
      // Łup wylatuje z pokonanego potwora, a wyrzucona broń – z rąk gracza.
      const loot = active && phase.name === 'foeDead' && index === last
      const thrown = active && phase.name === 'pickup' && phase.dropped !== null && index === last
      if (!loot && !thrown) {
        add(visible, x, y, 0, unit, (o) => {
          // Przedmiot połyskuje, żeby było widać, że można go podnieść.
          drawItem(view, { ...o, light: Math.max(0.75, o.light!) }, item)
          const twinkle = Math.sin((time % 1.6) * 6)
          const size = (o.scale * width) / 20
          if (twinkle > 0 && time % 1.6 < 0.53) drawSparkle(view, o.x + 4 * size, o.y - 5 * size, size * (0.5 + twinkle))
          if (active) this.addHotspot('item', o, width / 2, width * 0.6)
        })
        return
      }
      // Łuk na tyle niski, żeby łup nie chował się za napisem, a na koniec mały podskok.
      const flight = loot ? DURATION.foeDead * 0.68 : 460
      const t = clamp01(elapsed / flight)
      const hop = Math.sin(clamp01((elapsed - flight) / 200) * Math.PI) * 0.03
      const arc = Math.sin(t * Math.PI) * 0.19 + (1 - t) * 0.1 + hop
      const from = loot ? 0.1 : -0.2
      add(
        visible,
        x + fx * from * (1 - t),
        y + fy * from * (1 - t),
        Math.max(0, arc),
        unit,
        (o) => drawItem(view, { ...o, light: 1 }, item, (1 - t) * 9),
        { glow: 1 },
      )
    })
  }

  /** Podczas walki z bossem jego pióra zamykają wszystkie przejścia. */
  private addGates(visible: VisibleTile, queue: Queue, shut: number, time: number): void {
    if (shut <= 0.02) return
    const { view, eye, rays } = this
    for (const { arch } of visible.geometry.doors) {
      const [x, y] = [(arch.ax + arch.bx) / 2 + arch.nx * 0.02, (arch.ay + arch.by) / 2 + arch.ny * 0.02]
      queue.push({
        z: Math.max(0.03, rays.depthOf(x, y)),
        draw: () => drawFeatherGate(view, eye, { x, y, facing: Math.atan2(arch.nx, -arch.ny), half: DOOR, top: ARCH_TOP }, shut, time, { light: clamp01(Math.max(0.3, rays.glowAt(visible, x + arch.nx * 0.05, y + arch.ny * 0.05, 0.25) * 1.7)), visible: this.seen }),
      })
    }
  }

  /** Skarb wynurza się z rozsypującego się bossa, wiruje przed graczem i wpada mu w ręce. */
  private addHoard(add: Add, visible: VisibleTile, phase: Phase, elapsed: number, time: number): void {
    const { view, eye, front } = this
    const since = phase.name === 'trophy' ? elapsed + DURATION.bossDead - HOARD_RISES : elapsed - HOARD_RISES
    if (since < 0) return
    const rise = smooth(since / 700)
    const taken = phase.name === 'trophy' ? smooth((elapsed - DURATION.trophy + 650) / 600) : 0
    const ahead = mix(mix(0.14, 0.02, rise), -0.26, taken)
    const x = visible.tile.x + Math.sin(this.camera.front) * ahead
    const y = visible.tile.y - Math.cos(this.camera.front) * ahead
    const h = mix(mix(0.03, 0.2, rise) + Math.sin(clamp01(since / 700) * Math.PI) * 0.09 + Math.sin(time * 2.4) * 0.008, 0.1, taken)
    add(
      visible,
      x,
      y,
      h,
      HOARD_UNIT,
      (o) => {
        drawBurst(view, o.x, o.y - 8 * o.scale, since / 1300, 211, { count: 190, reach: front.height * 0.5, fall: front.height * 0.3, colors: [C.yellow, C.orange, C.white, C.yellow, C.gold], size: o.scale * 1.7 })
        drawHoard(view, eye, { x, y, h, facing: this.camera.front + Math.PI + time * 1.3, size: mix(0.5, 1.15, rise) }, time, { light: 1, visible: this.seen })
        for (let i = 0; i < 4; i++) {
          const beat = fract(time * 0.9 + i * 0.27)
          drawSparkle(view, o.x + (hash2(i, 212) - 0.5) * 30 * o.scale, o.y - (4 + hash2(i, 213) * 22) * o.scale, 4.5 * o.scale * Math.sin(beat * Math.PI))
        }
      },
      { glow: 1 },
    )
  }

  private addMonster(add: Add, visible: VisibleTile, foe: Monster, state: GameState, active: boolean, damage: number, elapsed: number, time: number): void {
    const { view, front, night, eye } = this
    const { phase } = state
    const { tile } = visible
    const isZeber = foe.kind === 'zeber'
    // Kto biega po ścianach, trzyma się ścian, a nie tego, jak ktoś na niego patrzy.
    const gaze = active || !isZeber ? this.camera.front : Math.round(bearingTo(eye, tile) / QUARTER) * QUARTER
    const fx = Math.sin(gaze)
    const fy = -Math.cos(gaze)
    const { unit, middle, crown, flesh } = MONSTERS[foe.kind]
    const stance = foeStance(foe.kind, active ? phase : { name: 'explore' }, elapsed, time, damage, MONSTERS[foe.kind].crown * MONSTERS[foe.kind].unit)
    const finale = active ? finaleOf(phase, elapsed) : null
    const rip = finale ? ripOf(finale, crown, ROOM / unit) : undefined
    if (finale && phase.name === 'foeDead') stance.solid = 1 - smooth((elapsed - 150) / 550)
    if (foe.dazed && !active) Object.assign(stance, { dizzy: 0.9, jaw: 0.5, turn: Math.sin(time * 2.2) * 0.08 })
    const wild = { run: 0, fit: 0, drink: 0 }
    const lunge = active ? lungeOf(phase, elapsed) : null
    if (lunge) {
      // Napadnięty ma łeb bossa przed samą twarzą (`drawLunge`), a kto patrzy z boku, widzi skok na ofiarę.
      if (this.mode === 'eyes') stance.solid = lunge.near > 0.1 ? 0 : 1
      else {
        stance.ahead = mix(stance.ahead, -0.02, lunge.near)
        stance.lift += Math.sin(lunge.near * Math.PI) * 0.06
        stance.swipe = lunge.near * 0.55
      }
    }
    if (isZeber && !finale && !lunge && phase.name !== 'foeDead') {
      const den = denOf(state, active, elapsed, time)
      const left = turnBetween(this.den, den.angle)
      const pace = (den.rush ? PROWL.rush : PROWL.calm) * this.step
      this.den += Math.max(-pace, Math.min(pace, left))
      const moving = smooth(Math.abs(left) / 0.35)
      wild.run = moving
      // Między podłogą, ścianami i sufitem idzie łukiem, a na suficie wisi głową w dół.
      const { side, lift, turn } = onRing(this.den, tile.kind)
      stance.side += side
      // Z bliska wisi trochę niżej, żeby jego łeb był na wysokości oczu.
      stance.lift += lift * (active && this.mode === 'eyes' ? 0.8 : 1)
      stance.turn += turn
      if (moving < 0.3) this.misbehave(stance, wild, den, time)
    } else if (isZeber) this.den = 0
    // Z boku widać go całego, więc nie musi się cofać, żeby zmieścić łeb w kadrze.
    if (active && foe.kind === 'zeber' && this.mode !== 'eyes') stance.ahead -= 0.1
    let ahead = active ? stance.ahead : 0
    if (isZeber && active) ahead *= (1 + Math.cos(this.den)) / 2
    let x = tile.x + fx * ahead - fy * stance.side
    let y = tile.y + fy * ahead + fx * stance.side
    if (phase.name === 'lure' && sameCell(phase.target, tile)) {
      // Wywabiony wytacza się z kąta na środek komnaty.
      const from = vectorOf(phase.dir)
      const far = 0.3 * (1 - smooth(elapsed / (DURATION.lure * 0.55)))
      x += from.x * far
      y += from.y * far
      stance.lift += Math.abs(Math.sin(elapsed * 0.012)) * 0.015 * Math.min(1, far * 20)
    }
    if (stance.solid > 0) {
      add(
        visible,
        x,
        y,
        stance.lift,
        unit,
        (o) => {
          // Bez świecy potwór jest ledwie cieniem, z którego świecą oczy.
          const light = active ? Math.max(o.light!, 1 - night * 0.52) : isZeber ? Math.max(0.3, o.light!) : o.light!
          const { lift, turn, stretch, solid, hurt } = stance
          const upright = isZeber ? (1 + Math.cos(this.den)) / 2 : 1
          const facing = active ? gaze + Math.PI : gaze + Math.PI + turnBetween(gaze + Math.PI, bearingTo({ x, y }, eye)) * upright
          const top = crown * o.scale * stretch[1]
          const stars = (behind: boolean) => {
            if ((active || foe.dazed) && stance.dizzy > 0) drawDizzyStars(view, o.x - Math.sin(turn) * top, o.y - Math.cos(turn) * top, 15 * o.scale, 1.7 * o.scale, time, stance.dizzy, behind)
          }
          stars(true)
          drawMonster(view, eye, { x, y, h: lift, facing, turn, stretch, size: isZeber ? BOSS_SIZE[tile.kind] : 1 }, foe.kind, { ...stance, ...wild, rip, time }, { light, solid, hurt, visible: this.seen }, stance.eyesOnly || (!active && light < 0.3))
          stars(false)
        },
        { glow: active ? 0.4 : 0 },
      )
    }
    if (finale && finale.gore === null && finale.blow && finale.at > HIT) this.addSplash(add, visible, x, y, middle + stance.lift, (finale.at - HIT) / 700, finale.shot, isBloody(finale.blow) ? 200 : 90, flesh)
    if (finale && finale.gore !== null) for (const late of [0, 90, 230]) this.addSplash(add, visible, x, y, middle, (finale.gore - BURST - late) / 1300, 61 + late, 330, flesh)
    if (phase.name === 'shot') this.addSplash(add, visible, x, y, 0.09, (elapsed - SHOT.fires) / 720, 71, 60, flesh)
    const struck = phase.name === 'playerHit'
    if (!active || (struck ? damage === 0 : phase.name !== 'foeDead')) return
    const strong = Math.min(9, damage)
    add(
      visible,
      x,
      y,
      struck ? middle : 0.1,
      SPLINTER,
      (o) => {
        if (struck) {
          drawBurst(view, o.x, o.y, elapsed / 720, 43, {
            count: 26 + strong * 14,
            reach: front.height * (0.24 + strong * 0.035),
            fall: front.height * 0.42,
            colors: flesh ? BLOOD : SPLINTERS,
            size: o.scale * (1.2 + strong * 0.22),
          })
          if (elapsed < 170) drawSparkle(view, o.x, o.y - 6 * o.scale, o.scale * (3 + strong * 1.2) * (1 - elapsed / 190))
        } else {
          // Ciało rozpada się w kłąb kurzu.
          drawBurst(view, o.x + 8 * o.scale, o.y, (elapsed - 80) / 950, 41, {
            count: 210,
            reach: front.height * 0.36,
            fall: front.height * -0.1,
            colors: DUST,
            size: o.scale * 1.9,
          })
        }
      },
      { glow: 1, bias: 0.1 },
    )
  }

  /** Co Zeber wyprawia, gdy akurat nigdzie nie biegnie: drapie mury, wrzeszczy, dygocze albo chłepcze krew. */
  private misbehave(stance: FoeStance, wild: { fit: number; drink: number }, { mischief }: Den, time: number): void {
    switch (mischief) {
      case 'claw': {
        const beat = fract(time * 2.6)
        stance.swipe = Math.max(stance.swipe, beat < 0.7 ? beat / 0.7 : 1 - (beat - 0.7) / 0.3)
        stance.jaw = Math.max(stance.jaw, 0.25)
        break
      }
      case 'scream':
        stance.jaw = 0.85 + Math.sin(time * 38) * 0.15
        stance.flare = Math.max(stance.flare, 0.8 + Math.sin(time * 9) * 0.15)
        wild.fit = 0.35
        break
      case 'twitch':
        wild.fit = 1
        stance.jaw = Math.max(stance.jaw, 0.4 * hash2(Math.floor(time * 12), 24))
        break
      case 'drink':
        wild.drink = 1
        stance.jaw = 0.35 + 0.3 * Math.sin(time * 14)
        break
    }
  }

  /** Fontanna krwi z trafionego ciała; z kościotrupów lecą przy okazji drzazgi. */
  private addSplash(add: Add, visible: VisibleTile, x: number, y: number, h: number, t: number, seed: number, count: number, flesh = false): void {
    if (t <= 0 || t >= 1) return
    const { view, front } = this
    add(
      visible,
      x,
      y,
      h,
      SPLINTER,
      (o) => {
        const size = Math.min(o.scale, front.height / 90)
        drawBurst(view, o.x, o.y, t, seed, { count, reach: front.height * 0.55, fall: front.height * 0.6, colors: BLOOD, size: size * 2.1 })
        if (!flesh) drawBurst(view, o.x, o.y, t, seed + 7, { count: count >> 2, reach: front.height * 0.5, fall: front.height * 0.7, colors: SPLINTERS, size: size * 2.4 })
      },
      { glow: 1, bias: 0.1 },
    )
  }

  /** Kałuże na podłodze: po wykończeniówkach i wokół Zebera, który zalewa krwią całą komnatę. */
  private addBlood(state: GameState, queue: Queue, visible: VisibleTile, active: boolean, elapsed: number): void {
    const { tile } = visible
    if (visible.reveal < 0.5) return
    for (const pool of this.stains.get(cellKey(tile)) ?? []) this.addPool(queue, visible, pool)
    const den = zeberTile(state)
    const away = den ? Math.abs(den.x - tile.x) + Math.abs(den.y - tile.y) : 9
    if (away > 1) return
    const flood = floodOf(state.phase, active, elapsed)
    const salt = saltOf(tile)
    const wide = tile.kind === 'chamber' ? 0.4 : 0.15
    for (let i = 0; i < (away ? 7 : 46); i++) {
      // Rozlewa się od środka ku ścianom.
      const far = away ? hash2(i, salt) : Math.sqrt((i + 0.5) / 46)
      const grown = away ? 1 : smooth((flood * 1.5 - far) / 0.5)
      if (grown <= 0.05) continue
      const angle = i * 2.4 + hash2(i, salt + 1)
      this.addPool(queue, visible, { x: tile.x + Math.cos(angle) * far * wide, y: tile.y + Math.sin(angle) * far * wide, size: (away ? 0.02 + hash2(i, salt + 2) * 0.03 : 0.055 + hash2(i, salt + 2) * 0.045) * grown, seed: salt + i * 13 })
    }
  }

  private addPool(queue: Queue, visible: VisibleTile, { x, y, size, seed }: Pool): void {
    const { eye, rays, view } = this
    const depth = rays.depthOf(x, y)
    if (depth < 0.1 || depth > 3.5 || size < 0.004) return
    const corners = Array.from({ length: 9 }, (_, k): readonly [number, number] | null => {
      const angle = (k / 9) * Math.PI * 2
      const far = size * (0.72 + hash2(seed * 5 + k, 85) * 0.5)
      const [px, py] = [x + Math.cos(angle) * far, y + Math.sin(angle) * far]
      const z = rays.depthOf(px, py)
      return z < 0.07 ? null : [eye.center + (eye.focal * rays.sideOf(px, py)) / z, -(eye.horizon + (eye.focal * eye.h) / z)]
    })
    if (!corners.every((corner) => corner !== null)) return
    const light = clamp01((0.12 + rays.glowAt(visible, x, y, 0.06) * 1.05) * (0.72 + hash2(seed, 86) * 0.4))
    queue.push({
      z: depth + 0.3,
      draw: () => new Brush(view, { x: 0, y: 0, scale: 1, seed: 19 + (seed % 97), visible: (px, py) => view.isOpen(px, py, depth - 0.12) }).poly(corners, POOL_INKS[Math.floor(light * 0.999 * POOL_INKS.length)], 0.4),
    })
  }

  /** Zapowiedzi Zebera: głowa wychylona zza muru ciemnej komnaty i stado wron. */
  private addOmens(add: Add, tiles: readonly VisibleTile[], state: GameState, time: number): void {
    const { view, eye } = this
    const { cell } = currentPlayer(state)
    const peek = peekNow(state, time)
    const room = peek && tiles.find(({ tile }) => sameCell(tile, peek.cell))
    if (peek && room && peek.out > 0.02) {
      const { x: dx, y: dy } = vectorOf(peek.dir)
      const aside = mix(PEEK_ASIDE[0], PEEK_ASIDE[1], peek.out) * peek.side
      const x = cell.x + dx * 0.61 - dy * aside
      const y = cell.y + dy * 0.61 + dx * aside
      const h = 0.29 + hash2(peek.seed, 25) * 0.09
      add(room, x, y, h, 0.0056, ({ light }) => drawPeek(view, eye, { x, y, h, facing: bearingTo({ x, y }, eye) }, peek.side, time, { light: Math.max(0.62, light!), visible: this.seen }), { glow: 0.62 })
    }
    const flock = flockNow(state, time)
    if (!flock) return
    // Wpadają jednym przejściem i wylatują innym, a gdy innego nie ma – znikają pod stropem nad głową gracza.
    const into = vectorOf(flock.from)
    const ways = ([0, 1, 2, 3] as const).filter((dir) => dir !== flock.from && passageAt(state.tiles, cell, dir) === 'open')
    const out = ways.length ? vectorOf(ways[flock.seed % ways.length]) : { x: -into.x * 0.45, y: -into.y * 0.45 }
    const roof = CEILING[currentTile(state).kind]
    for (let i = 0; i < FLOCK_SIZE; i++) {
      const t = flock.t * 1.5 - (i / FLOCK_SIZE) * 0.5
      if (t <= 0 || t >= 1) continue
      const luck = (salt: number) => hash2(flock.seed * 11 + i, salt) - 0.5
      const at = (s: number): readonly [number, number] => {
        const [a, b, c] = [(1 - s) ** 2, 2 * s * (1 - s), s * s]
        const wobble = Math.sin(s * 9 + i * 2) * 0.03 + luck(31) * 0.16
        return [cell.x + into.x * a + out.x * c + (luck(32) * b * 0.3 + wobble * Math.abs(into.y)), cell.y + into.y * a + out.y * c + (luck(33) * b * 0.3 + wobble * Math.abs(into.x))]
      }
      const [x, y] = at(t)
      const [nx, ny] = at(t + 0.02)
      const h = roof * (0.43 + luck(34) * 0.36) + Math.sin(t * 11 + i) * 0.02
      const visible = tiles.find(({ tile }) => sameCell(tile, { x: Math.round(x), y: Math.round(y) }))
      if (!visible) continue
      const facing = bearingTo({ x, y }, { x: nx, y: ny })
      add(visible, x, y, h, 0.0042, ({ light }) => drawCrow(view, eye, { x, y, h, facing, turn: luck(35) * 0.8, size: 1.1 + luck(36) * 0.5 }, Math.sin(time * 26 + i * 1.7), hash2(Math.floor(time * 7) + i, 37) > 0.5 ? 1 : 0, { light: Math.max(0.8, light!), visible: this.seen }), { glow: 0.8, bias: 0.05 })
    }
  }

  /** Czarna mgła, która ściele się po ziemi wokół Zebera. */
  private mistOf(state: GameState, tiles: readonly VisibleTile[], elapsed: number, time: number): Puff[] {
    const den = zeberTile(state)
    if (!den) return []
    const { eye, rays } = this
    const out: Puff[] = []
    for (const { tile, reveal } of tiles) {
      const away = Math.abs(den.x - tile.x) + Math.abs(den.y - tile.y)
      if (away > 1) continue
      const grown = floodOf(state.phase, sameCell(currentPlayer(state).cell, den), elapsed) * reveal
      const salt = saltOf(tile)
      const wide = tile.kind === 'chamber' ? 0.42 : 0.17
      for (let i = 0; i < (away ? 7 : 20); i++) {
        const drift = time * (0.12 + hash2(i, salt + 3) * 0.1) + i * 1.7
        const x = tile.x + Math.sin(drift + hash2(i, salt) * 6) * wide * (0.3 + hash2(i, salt + 4) * 0.7)
        const y = tile.y + Math.cos(drift * 0.8 + hash2(i, salt + 5) * 6) * wide * (0.3 + hash2(i, salt + 6) * 0.7)
        const z = rays.depthOf(x, y)
        if (z < 0.16) continue
        const h = 0.02 + hash2(i, salt + 7) * (away ? 0.06 : 0.13)
        out.push({
          x: eye.center + (eye.focal * rays.sideOf(x, y)) / z,
          y: eye.horizon + (eye.focal * (eye.h - h)) / z,
          radius: ((away ? 0.07 : 0.1) * eye.focal) / z,
          z,
          thick: (away ? 0.4 : 0.62) * grown * (0.7 + 0.3 * Math.sin(time * 0.9 + i * 2)),
          shift: (i * 29 + salt + time * 4) % 128,
        })
      }
    }
    return out
  }

  /** Krew na obiektywie: bryzga przy ciosie i spływa w dół. */
  private splatter(since: number, seed: number, count: number, length: number): void {
    const t = since / length
    if (t <= 0 || t >= 1) return
    const { front } = this
    const scale = front.height / HAND_UNITS
    const left = clamp01((1 - t) * 2.2)
    for (let i = 0; i < count; i++) {
      const luck = (salt: number) => hash2(seed * 17 + i, salt)
      // Środek kadru zostaje czysty.
      const angle = luck(1) * Math.PI * 2
      const far = 0.3 + luck(2) * 0.28
      const size = (1.4 + luck(3) ** 3 * 7) * Math.min(1, since / 60)
      const slide = (since / 1000) * (4 + luck(4) * 16) * (size > 3 ? 1 : 0.2)
      const b = new Brush(front, { x: front.width * (0.5 + Math.cos(angle) * far * 1.1), y: front.height * (0.5 + Math.sin(angle) * far), scale, seed: 61 + i, visible: (x, y) => hash2(x >> 1, y >> 1) < left })
      b.ellipse(0, -slide, size, size * 1.1, LENS_INK, 0.8)
      if (slide > 1) b.line(0, 0, 0, -slide, size * 0.25, size * 0.55, LENS_INK, 0.4)
      for (let k = 0; k < 3; k++) b.ellipse(Math.cos(k * 2.3 + i) * size * 1.7, Math.sin(k * 2.3 + i) * size * 1.6, size * 0.25, size * 0.25, LENS_INK, 0.3)
    }
  }

  private drawGore({ blow, at, gore, shot }: Finale): void {
    if (gore !== null) this.splatter(gore - BURST, 300 + shot, 26, 2300)
    else if (blow && isBloody(blow)) this.splatter(at - HIT, 300 + shot, 11, 800)
  }

  /** Drobiny unoszące się w lochu. `place` mówi, gdzie jest dana drobina w swoim wieku (0–1). */
  private addMotes(queue: Queue, at: Cell, count: number, speed: number, time: number, place: (i: number, luck: number, age: number) => readonly [number, number, number], colors?: readonly Color[]): void {
    const { view, rays, eye, front } = this
    queue.push({
      z: Math.max(0.1, rays.depthOf(at.x, at.y)),
      draw: () => {
        for (let i = 0; i < count; i++) {
          const cycle = time * (speed + hash2(i, 92) * 0.3) + hash2(i, 91)
          const age = fract(cycle)
          const [x, y, h] = place(i, hash2(i + Math.floor(cycle) * 7, 93), age)
          const z = rays.depthOf(x, y)
          if (z < 0.12) continue
          const px = eye.center + (eye.focal * rays.sideOf(x, y)) / z
          const py = eye.horizon + (eye.focal * (eye.h - h)) / z
          // Iskry tuż przy oku nie rosną w nieskończoność.
          const size = Math.min((0.007 * eye.focal) / z, front.height * 0.011)
          if (view.isOpen(Math.floor(px), Math.floor(py), z - 0.03)) drawEmber(view, px, py, size, age, colors)
        }
      },
    })
  }

  /** Iskry nad czerwonym kręgiem: wołają gracza ze zgaszoną świecą i strzelają w górę, gdy krąg pomaga. */
  private addEmbers(state: GameState, own: GameState | null, visible: VisibleTile, queue: Queue, elapsed: number, time: number): void {
    const flare = flareOf(state.phase, elapsed)
    if ((!own || currentPlayer(own).candle) && flare === 0) return
    this.addMotes(queue, visible.tile, Math.round(16 + flare * 70), 0.28 + flare * 0.25, time, (i, luck, age) => {
      const angle = luck * Math.PI * 2
      return [Math.cos(angle) * CIRCLE + Math.sin(time * 2 + i) * 0.012, Math.sin(angle) * CIRCLE, age * (0.16 + flare * 0.2)]
    })
  }

  /** Źródło uzdrowienia na środku komnaty. */
  private addFountain(add: Add, visible: VisibleTile, queue: Queue, phase: Phase, elapsed: number, time: number): void {
    const { tile, reveal } = visible
    if (reveal < 0.7) return
    add(visible, tile.x, tile.y, 0, FOUNTAIN_UNIT, (o) => drawFountain(this.view, { ...o, light: Math.max(0.55, o.light!) }, time))
    const flare = flareOf(phase, elapsed)
    this.addMotes(
      queue,
      tile,
      Math.round(9 + flare * 40),
      0.2 + flare * 0.2,
      time,
      (i, luck, age) => [tile.x + (luck - 0.5) * 0.24, tile.y + (hash2(i, 94) - 0.5) * 0.12, WATER_LEVEL + age * (0.18 + flare * 0.16)],
      WATER_MOTES,
    )
  }

  /** Morskie iskry wysypują się z działającego teleportu. */
  private addRift(queue: Queue, { ax, ay, bx, by, nx, ny }: Panel, time: number): void {
    const middle = { x: (ax + bx) / 2, y: (ay + by) / 2 }
    this.addMotes(
      queue,
      middle,
      22,
      0.22,
      time,
      (i, luck, age) => {
        const side = (luck - 0.5) * 0.3 + Math.sin(time * 1.3 + i) * 0.02
        const ahead = 0.03 + age * (0.1 + hash2(i, 95) * 0.18)
        return [middle.x + nx * ahead - ny * side, middle.y + ny * ahead + nx * side, 0.06 + hash2(i, 96) * 0.3 + (age - 0.5) * 0.08]
      },
      RIFT_MOTES,
    )
  }

  /** Światło Szamanki: trzy błędne ogniki krążą pod sklepieniem i sypią iskrami. */
  private addWisps(queue: Queue, { tile, magic }: VisibleTile, time: number): void {
    const { view, rays } = this
    const wide = tile.kind === 'chamber' ? 0.17 : 0.07
    const wispAt = (i: number, late: number): readonly [number, number, number] => {
      const turn = (time - late) * 1.1 + i * 2.09 + tile.x + tile.y * 2
      return [tile.x + Math.cos(turn) * wide, tile.y + Math.sin(turn) * wide, WISP_HEIGHT + Math.sin(turn * 1.7 + i) * 0.035]
    }
    this.addMotes(queue, tile, Math.round(26 * magic), 0.5, time, (i, luck, age) => {
      const [x, y, h] = wispAt(i % 3, age * 0.6)
      return [x + (luck - 0.5) * 0.05 * age, y, h - age * 0.09]
    }, RIFT_MOTES)
    for (let i = 0; i < 3; i++) {
      const [x, y, h] = wispAt(i, 0)
      const z = rays.depthOf(x, y)
      if (z < 0.12) continue
      queue.push({
        z,
        draw: () => {
          const spot = this.screenOf(x, y, h)
          const b = new Brush(view, { ...spot, scale: spot.scale * 0.01 * magic, seed: 53 + i, visible: (px, py) => view.isOpen(px, py, z - 0.03) })
          b.ellipse(0, 0, 2.3, 2.5, WISP.outer, 0.7)
          b.ellipse(0, 0.1, 1.3, 1.5, WISP.core, 0.3)
        },
      })
    }
  }

  /** Kłęby mroku, które wypływają z przejścia i rozchodzą się po pomieszczeniu. */
  private puffsOf(visible: VisibleTile, { border }: Door, time: number): Puff[] {
    const { eye, rays } = this
    const mx = (border.ax + border.bx) / 2
    const my = (border.ay + border.by) / 2
    if (rays.depthOf(mx, my) < 0.1) return []
    const out: Puff[] = []
    const count = 7 + Math.round(this.dread * 6)
    for (let i = 0; i < count; i++) {
      const cycle = time * (0.1 + hash2(i, border.seed) * 0.08) + hash2(i, border.seed + 1)
      const life = fract(cycle)
      const turn = Math.floor(cycle)
      const drift = (hash2(turn * 17 + i, border.seed + 2) - 0.5) * 2
      const ahead = 0.02 + life * (0.18 + hash2(turn + i * 5, border.seed + 3) * 0.2)
      const side = drift * (0.1 + life * 0.16) + Math.sin(time * 0.8 + i) * 0.02
      const x = mx + border.nx * ahead - border.ny * side
      const y = my + border.ny * ahead + border.nx * side
      const h = 0.03 + hash2(turn * 7 + i, border.seed + 4) * 0.3 * (0.4 + life * 0.8)
      const z = rays.depthOf(x, y)
      if (z < 0.16) continue
      out.push({
        x: eye.center + (eye.focal * rays.sideOf(x, y)) / z,
        y: eye.horizon + (eye.focal * (eye.h - h)) / z,
        radius: ((0.04 + life * 0.085) * eye.focal) / z,
        z,
        thick: Math.sin(Math.min(1, life * 1.15) * Math.PI) * (0.6 + this.dread * 0.2) * visible.reveal,
        shift: (i * 37 + turn * 11 + time * 3) % 128,
      })
    }
    return out
  }

  // ---------- Zwidy ----------

  private addVisions(add: Add, tiles: readonly VisibleTile[], time: number): void {
    const { dread, view, eye, rays } = this
    if (dread < DREAD.eyes) return
    /** Punkt za środkiem płytki, patrząc z miejsca gracza. Nie zależy od tego, gdzie gracz akurat patrzy. */
    const past = ({ x, y }: Cell, deep: number, side: number): readonly [number, number] => {
      const away = Math.hypot(x - eye.x, y - eye.y) || 1
      const dx = (x - eye.x) / away
      const dy = (y - eye.y) / away
      return [x + dx * deep - dy * side, y + dy * deep + dx * side]
    }

    // Oczy w mroku przejść i w szczelinach murów.
    tiles.forEach((visible) => {
      for (const { border } of visible.veils) {
        for (let i = 0; i < 1 + dread; i++) {
          const vision = visionNow(time, 3.4, border.seed + i * 57, (dread - DREAD.eyes) * 0.55 + 0.1, 2.1)
          if (!vision) continue
          const t = 0.15 + hash2(vision.seed, 1) * 0.7
          add(
            visible,
            mix(border.ax, border.bx, t) + border.nx * 0.03,
            mix(border.ay, border.by, t) + border.ny * 0.03,
            0.1 + hash2(vision.seed, 2) * 0.24,
            0.006,
            (o) => drawLurkingEyes(view, o, vision),
            { glow: 1 },
          )
        }
      }
    })

    // Szukamy pomieszczenia przed graczem, w którym zjawa może stanąć.
    const ahead = tiles
      .filter(({ tile, reveal }) => reveal === 1 && rays.depthOf(tile.x, tile.y) > 0.25)
      .sort((a, b) => rays.depthOf(a.tile.x, a.tile.y) - rays.depthOf(b.tile.x, b.tile.y))
    const room = ahead[0]
    if (!room) return

    if (dread > DREAD.scurry) {
      const run = visionNow(time, 6.5, 301, dread * 0.35, 0.85)
      if (run) {
        const way = run.seed % 2 ? 1 : -1
        const side = mix(-0.42, 0.42, run.t) * way
        const deep = 0.12 + hash2(run.seed, 7) * 0.2
        const [x, y] = past(room.tile, deep, side)
        const [nextX, nextY] = past(room.tile, deep, side + way)
        const facing = bearingTo({ x, y }, { x: nextX, y: nextY })
        const hop = Math.abs(Math.sin(run.t * 19)) * 0.02
        add(
          room,
          x,
          y,
          hop,
          MONSTERS.rat.unit * 0.6,
          () => drawMonster(view, eye, { x, y, h: hop, facing, size: 0.6 }, 'rat', { jaw: 0.6, time: time * 3 }, { light: 0.42, solid: run.presence, visible: this.seen }),
          { glow: 0.4 },
        )
      }
    }
    if (dread > DREAD.watcher) {
      const figure = visionNow(time, 5.2, 302, (dread - 0.35) * 0.55, 2)
      if (figure) {
        const host = ahead[Math.min(ahead.length - 1, figure.seed % 2)]
        const spread = host.tile.kind === 'chamber' ? 0.34 : 0.1
        const side = (hash2(figure.seed, 8) - 0.5) * 2 * spread
        const near = dread >= 1 ? figure.t * 0.22 : 0
        add(
          host,
          ...past(host.tile, 0.3 - near, side),
          0,
          0.42 / WATCHER_HEIGHT,
          (o) => drawWatcher(view, o, figure, time),
          { glow: 1 },
        )
      }
    }
  }

  private addHotspot(kind: Hotspot['kind'], o: BrushOptions, halfWidth: number, height: number): void {
    this.hotspots.push({
      kind,
      left: o.x - halfWidth * o.scale - 2,
      right: o.x + halfWidth * o.scale + 2,
      top: o.y - height * o.scale - 2,
      bottom: o.y + 4,
    })
  }

  hotspotAt(x: number, y: number): Hotspot | undefined {
    return this.hotspots.find((spot) => x >= spot.left && x <= spot.right && y >= spot.top && y <= spot.bottom)
  }

  // ---------- Pierwszy plan ----------

  /** Gdzie na ekranie, w ułamkach jego boków, wyskakują liczby obrażeń gracza i potwora. */
  private marksOf(state: GameState): Marks {
    const { width, height } = this.front
    const at = (x: number, y: number, h: number) => {
      const spot = this.screenOf(x, y, h)
      return { x: Math.max(0.3, Math.min(0.7, spot.x / width)), y: Math.max(0.08, Math.min(0.52, spot.y / height)) }
    }
    const { self } = this.camera
    const { cell } = currentPlayer(state)
    const { monster } = currentTile(state)
    return { player: at(self.x, self.y, 0.36), foe: at(cell.x, cell.y, monster ? MONSTERS[monster.kind].middle + 0.1 : 0.3) }
  }

  /** To, co z pierwszej osoby dzieje się na całym ekranie, a z zewnątrz – tylko wokół gracza, który ma turę. */
  private drawOutside(state: GameState, elapsed: number, time: number): void {
    const { front, view, rays, camera, cast } = this
    const { phase } = state
    const { x, y } = camera.self
    const depth = rays.depthOf(x, y)
    if (depth < 0.12) return
    const body = this.screenOf(x, y, EYE * 0.75)
    // Za murem nie widać ani iskier, ani dymu.
    if (!view.isOpen(Math.round(body.x), Math.round(body.y), depth - 0.05)) return
    const size = body.scale / front.height
    const small = (front.height / HAND_UNITS) * 0.55 * size
    const burst = (t: number, seed: number, count: number, reach: number, fall: number, colors: readonly Color[], wide = 1) =>
      drawBurst(front, body.x, body.y, t, seed, { count, reach: body.scale * reach, fall: body.scale * fall, colors, size: small * 2 * wide })
    const { front: way } = camera
    const foe = currentTile(state).monster
    const chest = foe && this.screenOf(x + (currentPlayer(state).cell.x - x) * 0.85 + Math.sin(way) * 0.02, y + (currentPlayer(state).cell.y - y) * 0.85 - Math.cos(way) * 0.02, MONSTERS[foe.kind].middle)
    switch (phase.name) {
      case 'nail': {
        const { since, rewind } = nailMove(phase, elapsed)
        const hand = this.screenOf(x, y, 0.21)
        if (since >= 0) drawBurst(front, hand.x, hand.y, since / 620, 151 + (phase.through && elapsed > 1500 ? 1 : 0), { count: phase.through ? 70 : 26, reach: body.scale * 0.16, fall: body.scale * 0.2, colors: BLOOD, size: small * 2 })
        if (rewind > 0) drawRewind(front, body.x, body.y, body.scale * 0.24, rewind, small * 0.9)
        break
      }
      case 'morph': {
        const { swap } = TURNING[phase.into]
        // Skóra pęka: krew, strzępy płaszcza i kłąb dymu, w którym zmienia się ciało.
        for (const late of [0, 90, 200]) burst((elapsed - swap + 170 - late) / 900, 161 + late, phase.into === 'beast' ? 120 : 70, 0.34, 0.12, late === 90 ? TATTERS : late ? SMOKE : BLOOD, late === 0 ? 1 : 1.8)
        const drip = elapsed / 380
        if (phase.into === 'beast' && elapsed > 700 && elapsed < swap) burst(fract(drip), 170 + Math.floor(drip), 16, 0.16, 0.16, BLOOD, 0.8)
        break
      }
      case 'maul':
        for (const at of MAUL.hits) {
          const { companion } = camera
          const prey = this.screenOf(companion.x, companion.y, mix(0.24, 0.05, smooth((elapsed - MAUL.falls) / 900)))
          drawBurst(front, prey.x, prey.y, (elapsed - at) / 780, 181 + at, { count: 90, reach: prey.scale * 0.26, fall: prey.scale * 0.2, colors: BLOOD, size: small * 2.2 })
        }
        break
      case 'foeHit':
        if (phase.face > 0) burst(elapsed / 760, 47, 34 * phase.face, 0.24, 0.24, BLOOD)
        break
      case 'scareHit':
      case 'curseBite':
        burst(elapsed / 900, 47, 80, 0.26, 0.05, [C.pink, C.purple, C.white, C.rose])
        break
      case 'spellCast':
      case 'ritualCast': {
        // Z uniesionej dłoni zrywa się znak i leci do celu.
        const target = phase.name === 'spellCast' && phase.spell !== 'healing' && chest ? chest : phase.spell === 'healing' ? body : { x: body.x, y: -front.height * 0.1 }
        drawSpellFlight(front, phase.spell, elapsed, DURATION.spellCast, this.screenOf(x, y, 0.4), target, size)
        break
      }
      case 'spellHit':
        if (chest) drawSpellHit(front, phase.spell, elapsed, chest, small, 0.7)
        break
      case 'glow':
        burst((elapsed - CAST.burst) / 620, 101, 160, 0.5, 0, [...RIFT_MOTES, C.white])
        break
      case 'relight':
        burst((elapsed - RELIGHT.lit) / 620, 99, 50, 0.16, -0.05, [C.yellow, C.orange, C.white, C.red])
        break
      case 'glide':
        // Gubi pióra, gdy się kurczy.
        for (const late of [0, 120]) burst((elapsed - GLIDE.out - late) / 900, 141 + late, 60, 0.3, 0.06, AIR, 1.3)
        break
      case 'perch':
        burst((elapsed - PERCH.hops - 200) / 800, 145, 50, 0.24, 0.1, AIR, 1.3)
        break
      case 'scout':
        burst(fract(elapsed / 620), 146 + Math.floor(elapsed / 620), 16, 0.3, 0.14, AIR, 1.1)
        break
      case 'shot': {
        const since = elapsed - SHOT.fires
        const muzzle = this.screenOf(x + Math.sin(way) * 0.16, y - Math.cos(way) * 0.16, 0.2)
        if (since > 0 && since < 110) drawSparkle(front, muzzle.x, muzzle.y, small * 9)
        drawBurst(front, muzzle.x, muzzle.y, since / 800, 147, { count: 70, reach: body.scale * 0.2, fall: body.scale * -0.1, colors: DUST, size: small * 2.4 })
        break
      }
      case 'batFlight':
      case 'batLand': {
        const landing = phase.name === 'batLand'
        for (const late of [0, 110]) burst((elapsed - (landing ? 200 : MORPH.burst) - late) / 950, 131 + late, 150, 0.32, -0.08, SMOKE, 1.7)
        const wings = landing ? 1 - smooth(elapsed / 420) : smooth((elapsed - MORPH.spread) / (MORPH.grown - MORPH.spread))
        if (wings <= 0) break
        const flap = Math.sin(time * FLAPS)
        const air = this.screenOf(x, y, EYE + 0.05 + flap * 0.008)
        drawBat(front, air.x, air.y, air.scale * 0.0062 * wings, PLAYER_LOOKS[cast[cast.length - 1].index], { flap, bank: camera.bank * 0.8 }, 1)
        break
      }
    }
  }

  private drawFront(state: GameState, elapsed: number, dt: number, time: number, flame: number): void {
    const { phase } = state
    const { front } = this
    const scale = front.height / HAND_UNITS
    const gale = galeOf(state, elapsed)
    if (gale > 0) drawGale(front, time, gale, scale)
    const player = currentPlayer(state)
    const outfit = outfitOf(bodyAt(state, elapsed), PLAYER_LOOKS[state.current], player.wounds)
    // Patrzymy na siebie z zewnątrz, więc własnych rąk nie widać.
    const outside = phase.name === 'morph' && insight(phase, elapsed) < 1
    if (!player.downed && !isIntro(phase) && phase.name !== 'wake' && phase.name !== 'rise' && !isWinged(phase, elapsed) && !outside) this.drawHands(state, outfit, elapsed, dt, time, flame, scale)
    else {
      this.guard = null
      this.blade = null
      if (phase.name === 'crawl') this.drawCrawlingHands(outfit, elapsed, scale, currentTile(state).lit ? 0.8 : 0.5)
      if (phase.name === 'heal') this.drawSippingHand(state, outfit, elapsed, scale, 0.8)
      this.drawFloorHands(state, outfit, elapsed, scale, currentTile(state).lit ? 0.75 : 0.5)
    }
    if (phase.name === 'batFlight' || phase.name === 'batLand') this.drawFlight(state, elapsed, time, scale)
    if (phase.name === 'glide' || phase.name === 'scout') this.drawFlapping(phase, elapsed, time, scale)
    if (phase.name === 'perch') drawHearts(front, (elapsed - 350) / 1500)
    if (phase.name === 'ritualCast') drawSpellCast(front, phase.spell, elapsed, DURATION.spellCast, this.targetOf(state, phase.spell), scale, isGhost(player))
    if (phase.name === 'curseStrike' || phase.name === 'curseBite') drawSpellHit(front, 'death', elapsed, { x: front.width / 2, y: front.height * 0.53 }, scale, 2.5)
    if (phase.name === 'nail') this.drawExorcism(phase, outfit, elapsed, scale)
    if (phase.name === 'maul') {
      const { companion } = this.camera
      for (const at of MAUL.hits) {
        const prey = this.screenOf(companion.x, companion.y, mix(0.24, 0.06, smooth((elapsed - MAUL.falls) / 900)))
        drawBurst(front, prey.x, Math.min(prey.y, front.height * 0.75), (elapsed - at) / 820, 181 + at, { count: 130, reach: front.height * 0.5, fall: front.height * 0.45, colors: BLOOD, size: scale * 2.3 })
      }
    }
    if (this.body.struck !== null && this.mode === 'body' && this.mauled) {
      // Bestia rozszarpuje gracza, którego oczami patrzymy.
      for (const at of MAUL.hits) if (elapsed >= at) drawClaws(front, elapsed - at, 3, scale)
    }
    if (phase.name === 'batLand') drawHearts(front, (elapsed - 500) / (DURATION.batLand - 500))
    if (phase.name === 'heal') drawHearts(front, (elapsed - SIP.mouth + 200) / (DURATION.heal - SIP.mouth + 200))
    const phantom = phantomStance(phase, elapsed, this.scareSide)
    if (phantom) {
      const scare = 'scare' in phase ? phase.scare : 'by' in phase && isScare(phase.by) ? phase.by : null
      if (scare) drawPhantom(front, scare, phantom, time)
    }
    const lunge = lungeOf(phase, elapsed)
    if (lunge && lunge.near > 0.1) drawLunge(front, this.eye, front.height, lunge.near, lunge.jaw, time, { light: 0.95 })
    if (phase.name === 'event' && phase.boss) this.splatter(elapsed - BOSS.lands, 7, 20, DURATION.eventBoss - BOSS.lands)
    if (phase.name === 'spellCast' || phase.name === 'spellHit') {
      const { cell } = player
      const { kind } = currentTile(state).monster!
      const chest = this.screenOf(cell.x + Math.sin(this.camera.front) * FOE_AHEAD, cell.y - Math.cos(this.camera.front) * FOE_AHEAD, MONSTERS[kind].middle)
      if (phase.name === 'spellCast') drawSpellCast(front, phase.spell, elapsed, DURATION.spellCast, phase.spell === 'healing' ? this.targetOf(state, phase.spell) : chest, scale, isGhost(player))
      else drawSpellHit(front, phase.spell, elapsed, chest, scale)
    }
    if (phase.name === 'foeHit' && phase.face > 0) {
      drawClaws(front, elapsed, phase.face, scale)
      drawBurst(front, front.width / 2, front.height * 0.45, elapsed / 760, 47, {
        count: 40 * phase.face,
        reach: front.height * 0.6,
        fall: front.height * 0.5,
        colors: BLOOD,
        size: scale * 2,
      })
    }
  }

  /** Dokąd leci znak rzucony na gracza: ozdrowienie w samego rzucającego, a czar śmierci w stronę ofiary, choćby za mur. Gdy może trafić kilka osób, nikt jeszcze nie wie, kogo wybierze: leci przed siebie. */
  private targetOf(state: GameState, spell: SpellKind): { x: number; y: number } {
    const { width, height } = this.front
    if (spell === 'healing') return { x: width / 2, y: height * 1.02 }
    const victims = victimsOf(state)
    if (victims.length !== 1) return { x: width / 2, y: height * 0.42 }
    const other = state.players[victims[0]]
    const spot = sameCell(other.cell, currentPlayer(state).cell) ? (this.camera.others.find(({ index }) => index === victims[0])?.pose ?? other.cell) : other.cell
    const angle = turnBetween(this.camera.yaw, bearingTo(this.camera, spot))
    // Poza ekranem znak wylatuje tą krawędzią, za którą jest ofiara.
    return { x: width / 2 + Math.tan(Math.max(-1.25, Math.min(1.25, angle))) * height * FOCAL, y: height * 0.42 }
  }

  /** Przemiana i lot oczami nietoperza: dym, a potem pęd i własne skrzydła po bokach. Z zewnątrz rysuje go `drawOutside`. */
  private drawFlight(state: GameState, elapsed: number, time: number, scale: number): void {
    const { front, camera, mode } = this
    const { phase } = state
    const { width, height } = front
    const landing = phase.name === 'batLand'
    const near = phase.name !== 'batFlight' ? 1 : elapsed < MORPH.out ? 0 : insight(phase, elapsed)
    const shown = landing ? 1 - smooth(elapsed / 480) : smooth((near - 0.82) / 0.18)
    if (shown > 0) {
      if (!landing) drawRush(front, time * 0.55, shown * 0.55, scale)
      drawOwnWings(front, { flap: 0.2 + Math.sin(time * FLAPS) * 0.55, bank: camera.bank * 0.5 }, shown)
    }
    if (mode !== 'ride') drawMorph(front, width / 2, height * (landing ? 0.8 : 0.92), (elapsed - (landing ? 260 : 60)) / 950, scale)
  }

  /** Skrzydła Papuga widziane jego oczami: w locie na ramię i gdy wabi potwora z progu. */
  private drawFlapping(phase: Extract<Phase, { name: 'glide' | 'scout' }>, elapsed: number, time: number, scale: number): void {
    const { front, camera } = this
    const gliding = phase.name === 'glide'
    const near = gliding ? (elapsed < GLIDE.out ? 0 : insight(phase, elapsed)) : 1
    const shown = gliding ? smooth((near - 0.82) / 0.18) : smooth(elapsed / 240) * (1 - smooth((elapsed - DURATION.scout + 380) / 300))
    if (shown <= 0) return
    if (gliding) drawRush(front, time * 0.55, shown * 0.4, scale, AIR)
    drawOwnWings(front, { flap: 0.2 + Math.sin(time * (gliding ? FLAPS : 17)) * (gliding ? 0.5 : 0.7), bank: gliding ? camera.bank * 0.5 : 0 }, shown, true)
    // Pogubione piórka.
    for (let i = 0; i < 7; i++) {
      const age = fract(time * 0.7 + hash2(i, 41))
      const turn = hash2(Math.floor(time * 0.7 + hash2(i, 41)) + i * 9, 42)
      const b = new Brush(front, { x: front.width * (0.12 + turn * 0.76) + Math.sin(age * 9 + i) * 5 * scale, y: front.height * (0.45 + age * 0.55), scale, seed: 63 + i })
      b.ellipse(0, 0, 1, 2.6, { ramp: [AIR[2 + (i % 4)]], glows: true }, 0.3)
    }
  }

  /** Lewa pięść wbija gwóźdź w prawą dłoń (albo odwrotnie), tryska krew, a potem czas rusza wstecz. */
  private drawExorcism(phase: Extract<Phase, { name: 'nail' }>, outfit: Outfit, elapsed: number, scale: number): void {
    const { front } = this
    const { width, height } = front
    const { raised, drive, wound, since, rewind } = nailMove(phase, elapsed)
    const left = phase.hand === 'left'
    const at = { x: width * 0.5 + 6 * scale, y: height * 0.43 + (1 - raised) * height * 1.1 }
    if (rewind > 0) drawRewind(front, width / 2, height * 0.42, height * 0.37, rewind, scale)
    if (raised > 0.01) {
      const jolt = since >= 0 ? Math.exp(-since / 90) * 3 * scale : 0
      drawNailing(left ? mirrorOf(front) : front, { x: at.x + jolt, y: at.y + jolt, scale: scale * 0.92, seed: 33, light: 0.95 }, left ? mirrored(outfit) : outfit, { drive, wound, clench: Math.min(1, drive * (phase.through ? 1 : 0.5) + (since >= 0 ? Math.exp(-since / 260) * 0.4 : 0)), through: phase.through })
    }
    const x = left ? width - at.x : at.x
    if (since >= 0) drawBurst(front, x, at.y, since / 700, 151 + (phase.through && drive > 0.6 ? 1 : 0), { count: phase.through ? 130 : 34, reach: height * (phase.through ? 0.5 : 0.24), fall: height * 0.4, colors: BLOOD, size: scale * 1.8 })
  }

  /** Łapy bestii: w spokoju zwisają przy brzegach ekranu, w biegu na zmianę garną ziemię, a nad ofiarą tną raz jedna, raz druga. */
  private movePaws(state: GameState, outfit: Outfit, elapsed: number, dt: number, time: number, scale: number, light: number): void {
    const { front, camera } = this
    const { phase } = state
    const reach = this.reachOf(scale)
    const flinch = this.flinch()
    const duel = isDuel(phase) && phase.name !== 'morph'
    const paw = (known: BladePose | null, second: boolean): BladePose => {
      const way = second ? -1 : 1
      let target: BladePose & { quick: boolean } = { x: -reach + 6 + camera.stride * 2 * way, y: 13 + Math.sin(time * 1.7 + way) * 1.1 + camera.stride * 5 * way, turn: -0.3, quick: false }
      let [played, since]: [Phase, number] = [phase, elapsed]
      if (duel) target = bladeTarget(phase, elapsed, time + (second ? 1.3 : 0), reach, second ? SECOND_CUT : 0)
      if (phase.name === 'pounce') {
        // Łapy uderzają o ziemię na zmianę: jedna sięga daleko w przód, druga już się odpycha.
        const beat = Math.sin((elapsed / DURATION.pounceStep + (second ? 0.5 : 0) + phase.step * 0.5) * Math.PI * 2)
        target = { x: -reach + 14 + beat * 13, y: 24 + beat * 30, turn: -0.35 - beat * 0.35, quick: false }
      }
      if (phase.name === 'maul') {
        const hit = MAUL.hits.findIndex((at, i) => (i % 2 === 1) === second && elapsed < at + 420)
        const begun = hit < 0 ? -1 : elapsed - MAUL.hits[hit] + DURATION.playerStrike
        if (begun >= 0) {
          played = { name: 'playerStrike', face: 1, extra: null }
          since = begun
          target = bladeTarget(played, since, time, reach)
        } else target = { x: -reach + 8, y: 40, turn: -0.2, quick: false }
      }
      if (phase.name === 'loot') target = { x: -reach + 24, y: 30, turn: -0.75, quick: false }
      const pose = known ?? { x: -reach, y: -80, turn: 0 }
      follow(pose, target, dt)
      const shown = { ...pose, x: pose.x + flinch.side * way, y: pose.y - flinch.drop }
      drawBlade(second ? mirrorOf(front) : front, second ? mirrored(outfit) : outfit, 'claws', shown, played, since, scale * 1.12, light, second)
      return pose
    }
    this.blade = paw(this.blade, false)
    this.guard = paw(this.guard, true)
  }

  private drawHands(state: GameState, outfit: Outfit, elapsed: number, dt: number, time: number, flame: number, scale: number): void {
    const { phase } = state
    const { width, height } = this.front
    const { camera, front } = this
    // Dłonie widać tak dobrze, jak pali się świeca; pochodnie i czary w pokoju też pomagają.
    const magic = magicOf(state, elapsed)
    const around = currentTile(state).lit ? 0.75 : magic && inGlow(magic.cell, currentTile(state)) ? 0.4 + 0.35 * magic.level : 0.4
    const light = Math.max(Math.min(1, 0.3 + 0.7 * flame), around)

    // W czasie egzorcyzmu obie ręce są zajęte gwoździem.
    if (phase.name === 'nail') {
      this.blade = null
      return
    }
    const beast = outfit.furry === true
    // Płaszcz wjeżdża od dołu, gdy gracz zerka na kieszeń.
    const bow = phase.name === 'pickup' ? smooth((camera.glance - 0.24) / 0.1) : 0
    const coat: BrushOptions = { x: width * 0.5 - 4 * scale, y: height + (1 - bow) * 52 * scale, scale, seed: 31, light }
    if (bow > 0) drawCoat(front, coat, outfit)
    if (phase.name === 'pickup') this.drawPickingHand(state, outfit, phase.item, elapsed, coat, scale, light)
    if (bow > 0) drawPocket(front, coat, outfit)
    if (phase.name === 'heal') this.drawSippingHand(state, outfit, elapsed, scale, light)
    if (phase.name === 'glow') this.drawCastingHand(outfit, elapsed, time, scale)
    if (phase.name === 'unlock' || (phase.name === 'chestOpen' && elapsed < 420)) this.drawKeyHand(state, outfit, elapsed, scale, light)
    if (beast) {
      this.movePaws(state, outfit, elapsed, dt, time, scale, Math.max(light, 0.7))
      return
    }
    this.moveBlade(state, outfit, elapsed, dt, time, scale, light)
    this.moveSoreHand(phase, outfit, dt, time, scale, light)
    if (bodyAt(state, elapsed) === 'lowca') this.moveCane(phase, outfit, dt, time, scale, light)
    if (isFencing(currentPlayer(state))) {
      this.moveGuard(outfit, phase, elapsed, dt, time, scale, light, bow * 40 + Math.abs(camera.stride) * 3)
      return
    }
    this.guard = null

    let drop = Math.sin(time * 1.7) * 0.6 + Math.abs(camera.stride) * 2.4 + bow * 14
    drop += Math.sin(time * 23) * Math.max(0, this.dread - 0.5) * 1.3
    // Na kacu ręka ze świecą nie nadąża za resztą ciała.
    let side = camera.stride * 0.6 + bow * 13 - camera.tipsy * 9
    drop += Math.abs(camera.tipsy) * 5
    if (phase.name === 'fate') drop += (1 - smooth(elapsed / 420)) * (state.nailed ? 60 : 0)
    if (phase.name === 'morph') drop += Math.sin(elapsed * 0.09) * 3 * smooth(elapsed / 300)
    if (phase.name === 'turnIntro') drop += (1 - smooth((elapsed - 500) / 700)) * 50
    if (phase.name === 'retreat') drop += 12
    if (phase.name === 'batFlight' || phase.name === 'glide' || phase.name === 'scout') drop += smooth(elapsed / WINGS.grown) * 60
    if (phase.name === 'perch') drop += (1 - smooth((elapsed - PERCH.home) / 300)) * 60
    if (phase.name === 'batLand') drop += (1 - smooth((elapsed - WINGS.gone) / 500)) * 60
    if (phase.name === 'playerStrike') side += smooth(elapsed / DURATION.playerStrike) * 9
    if (phase.name === 'playerHit') side += (1 - smooth(elapsed / 420)) * 9
    if (phase.name === 'scareHit' || (phase.name === 'foeHit' && phase.face > 0)) {
      // Cios szarpie ręką ze świecą.
      const jolt = Math.exp(-elapsed / 190)
      drop += jolt * 16 + Math.sin(elapsed * 0.05) * jolt * 4
      side += jolt * 12
    }
    const gale = galeOf(state, elapsed)
    if (gale > 0) {
      side += (Math.sin(time * 17) * 1.2 + 4) * gale
      drop += Math.sin(time * 13) * 1.4 * gale
    }
    const spot = this.candleSpot()
    if (phase.name === 'relight') {
      // Ręka schodzi nad krąg, sięga w górę do pochodni albo do świecy innego gracza i wraca z ogniem.
      const reach = smooth(elapsed / RELIGHT.reach) * (1 - smooth((elapsed - RELIGHT.lit - 260) / 520))
      const fire = fireNearby(state)
      const torch = fire === 'torches' ? nearestTorch(state, currentTile(state), camera) : null
      const source = fire === 'player' ? candleOf(this.camera.companion) : torch && { x: torch.x, y: torch.y, h: torch.height + 0.1 }
      if (source) {
        const their = this.screenOf(source.x, source.y, source.h)
        side += reach * ((their.x - spot.x) / scale)
        drop += reach * ((their.y - spot.y) / scale + 41.5)
      } else if (fire === 'magic') {
        // Szamanka unosi świecę do ust i szepcze.
        side -= reach * 16
        drop -= reach * 10
      } else {
        side -= reach * ((spot.x - width * 0.56) / scale)
        drop += reach * 9
      }
    }
    const flinch = this.flinch()
    drop += flinch.drop
    side += flinch.side
    const x = Math.round(spot.x + side * scale)
    const y = Math.round(spot.y + drop * scale)
    const bend = gale > 0 ? Math.min(1, gale * 1.1 + Math.sin(time * 21) * 0.15) : Math.max(-0.5, Math.min(0.5, -camera.stride * 0.25))
    // Dłoń i świeca to modele, a ogień to nadal psiknięcia sprayu.
    drawCandleHand(front, { x, y, scale, seed: 23, light }, outfit)
    drawFlame(front, { x, y, scale, seed: 23 }, 0.2, 40.4, 6.4 * flame, time, 7, bend)

    const wick = { x: x + 0.4 * scale, y: y - 41.5 * scale }
    if (flame < 0.05) {
      const fresh = phase.name === 'gust' ? 1 - 0.65 * clamp01((elapsed - GUST.dies - 500) / 900) : 0.35
      drawWick(front, wick.x, wick.y, scale, time, fresh, gale)
    } else {
      // Iskry wokół płomienia.
      for (let i = 0; i < 5; i++) {
        const cycle = time * (0.5 + hash2(i, 95) * 0.5) + hash2(i, 96)
        const age = fract(cycle)
        const turn = hash2(Math.floor(cycle) * 5 + i, 97) - 0.5
        drawEmber(front, wick.x + (turn * 14 + Math.sin(age * 8 + i) * 1.5 + bend * age * 26) * scale, wick.y - (3 + age * 17) * scale, scale * 0.75, age)
      }
    }
    if (phase.name === 'relight') {
      const magical = fireNearby(state) === 'magic'
      // Czary najpierw zbierają iskry wokół knota, a potem strzela z niego płomień.
      const gather = elapsed / RELIGHT.lit
      for (let i = 0; magical && gather < 1 && i < 24; i++) {
        const far = (1 - gather) * (12 + hash2(i, 98) * 26) * scale
        const angle = hash2(i, 99) * Math.PI * 2 + gather * 5
        drawEmber(front, wick.x + Math.cos(angle) * far, wick.y + Math.sin(angle) * far, scale * 1.5, 0.3 + hash2(i, 97) * 0.5, RIFT_MOTES)
      }
      drawBurst(front, wick.x, wick.y - 3 * scale, (elapsed - RELIGHT.lit) / 620, 99, {
        count: 60,
        reach: 34 * scale,
        fall: -10 * scale,
        colors: magical ? [...RIFT_MOTES, C.yellow] : [C.yellow, C.orange, C.white, C.red],
        size: scale * 1.3,
      })
    }
  }

  /** Druga szabla: zawsze w prawej ręce, a w walce tnie tuż po pierwszej. */
  private moveGuard(outfit: Outfit, phase: Phase, elapsed: number, dt: number, time: number, scale: number, light: number, drop: number): void {
    const { front } = this
    const reach = this.reachOf(scale)
    const target = isDuel(phase)
      ? bladeTarget(phase, elapsed, time + 1.3, reach, SECOND_CUT)
      : { x: -reach + 4, y: 14 - drop + Math.sin(time * 1.7) * 0.8, turn: -0.36, quick: false }
    this.guard ??= { x: -reach, y: -80, turn: 0 }
    follow(this.guard, target, dt)
    const { drop: low, side } = this.flinch()
    drawBlade(mirrorOf(front), outfit, 'sword', { ...this.guard, x: this.guard.x - side, y: this.guard.y - low }, phase, elapsed, scale, light, true)
  }

  /** Jak daleko od środka ekranu trzymane są dłonie, w jednostkach rysunku. */
  private reachOf(scale: number): number {
    const { width, height } = this.front
    return Math.min(width * 0.27, height * 0.56) / scale + 6
  }

  /** O ile dłonie uciekają w dół i na bok, gdy ciało robi unik albo obrywa. */
  private flinch(): { drop: number; side: number } {
    const { seen } = this.eyes
    if (!seen) return { drop: 0, side: 0 }
    return { drop: (1 - seen.up) * 42 + Math.max(0, -seen.ahead) * 150, side: seen.side * -90 - seen.twist * 12 }
  }

  /** Dłonie przy upadku i wstawaniu: najpierw szukają oparcia w powietrzu, a potem opierają się o ziemię. */
  private drawFloorHands(state: GameState, outfit: Outfit, elapsed: number, scale: number, light: number): void {
    const { front } = this
    const { phase } = state
    const rising = risingAt(phase, elapsed)
    const bump = (t: number, from: number, to: number) => Math.sin(clamp01((t - from) / (to - from)) * Math.PI) ** 0.6
    let [left, right, grip] = [0, 0, 0.1]
    if (rising !== null) {
      // Najpierw jedna dłoń, potem druga; odrywają się razem, gdy gracz staje na nogi.
      left = bump(rising, 0.16, 0.72) * 0.62
      right = bump(rising, 0.27, 0.78) * 0.62
    } else if (phase.name === 'fall') {
      const t = elapsed / DURATION.fall
      const flung = bump(t, 0.02, 0.3)
      left = Math.max(flung * 0.95, bump(t, 0.3, 0.66) * 0.55)
      right = Math.max(flung * 0.8, bump(t, 0.34, 0.68) * 0.6)
      grip = 0.05 + 0.3 * smooth((t - 0.3) / 0.2)
    } else return
    const { roll } = this.eyes
    const hand = (buffer: ReturnType<typeof mirrorOf>, worn: Outfit, up: number, sun: number, lean: number) => {
      if (up > 0.02) drawFreeHand(buffer, { x: front.width * (0.33 - up * 0.04), y: front.height * (1.42 - up * 1.04 + lean), scale: scale * 1.08, seed: 29, light, sun: [sun, 0.5, 0.62] }, worn, grip)
    }
    hand(front, outfit, left, 0.6, roll * 0.12)
    hand(mirrorOf(front), mirrored(outfit), right, -0.6, roll * -0.12)
  }

  /** Czołganie: dłonie na zmianę wysuwają się do przodu i podciągają ciało. */
  private drawCrawlingHands(outfit: Outfit, elapsed: number, scale: number, light: number): void {
    const { front } = this
    const pull = (elapsed / DURATION.crawl) * 3 * Math.PI
    const hand = (buffer: ReturnType<typeof mirrorOf>, way: number, sun: number) => {
      const out = Math.max(0, Math.sin(pull) * way)
      const y = front.height * (1.06 - out * 0.3)
      drawFreeHand(buffer, { x: front.width * (0.34 + out * 0.05), y, scale: scale * (1.05 - out * 0.15), seed: 29, light, sun: [sun, 0.5, 0.62] }, outfit, 0.25 + 0.5 * (1 - out))
    }
    hand(front, 1, 0.6)
    hand(mirrorOf(front), -1, -0.6)
  }

  /** Lewa dłoń Szamanki unosi iskrę, która rozbłyska światłem. */
  private drawCastingHand(outfit: Outfit, elapsed: number, time: number, scale: number): void {
    const { front } = this
    const { width, height } = front
    const up = smooth(elapsed / CAST.raised) * (1 - smooth((elapsed - CAST.spread) / 220))
    const x = width * 0.4
    const y = mix(height * 1.4, height * 0.62, up)
    drawFreeHand(front, { x, y, scale, seed: 29, light: 0.55 + 0.45 * up }, outfit, 0.12)
    const swell = smooth((elapsed - 160) / (CAST.burst - 160)) * (1 - smooth((elapsed - CAST.burst) / 260))
    const at = { x: x - 2 * scale, y: y - 15 * scale }
    if (swell > 0) {
      const b = new Brush(front, { ...at, scale: scale * swell, seed: 57 })
      b.ellipse(0, 0, 9 + Math.sin(time * 30) * 0.6, 9, WISP.outer, 1.2)
      b.ellipse(0, 0, 5.4, 5.4, WISP.core, 0.6)
      for (let i = 0; i < 22; i++) {
        const age = fract(time * 1.7 + hash2(i, 51))
        const angle = hash2(i, 52) * Math.PI * 2 + age * 2
        const far = (1 - age) * 30 * scale
        drawEmber(front, at.x + Math.cos(angle) * far, at.y + Math.sin(angle) * far, scale * 1.4, 0.8 - age * 0.7, RIFT_MOTES)
      }
    }
    drawBurst(front, at.x, at.y, (elapsed - CAST.burst) / 620, 101, { count: 240, reach: height * 0.85, fall: 0, colors: [...RIFT_MOTES, C.white], size: scale * 2 })
  }

  /** Broń w lewej ręce: widać ją od ataku potwora do jego śmierci. */
  private moveBlade(state: GameState, outfit: Outfit, elapsed: number, dt: number, time: number, scale: number, light: number): void {
    const { phase } = state
    const fighting = isDuel(phase)
    if (!fighting && !this.blade) return
    const reach = this.reachOf(scale)
    const target = fighting ? bladeTarget(phase, elapsed, time, reach) : { x: -reach - 10, y: -80, turn: 0.2, quick: false }
    this.blade ??= { x: -reach, y: -80, turn: 0 }
    follow(this.blade, target, dt)
    const player = currentPlayer(state)
    const flinch = this.flinch()
    const held = wieldedBy(player)
    if (!fighting && this.blade.y < -66) this.blade = null
    else drawBlade(this.front, outfit, held, { ...this.blade, x: this.blade.x + flinch.side, y: this.blade.y - flinch.drop }, phase, elapsed, scale, light)
  }

  /** Przebita lewa dłoń: nic już nie utrzyma, więc Łowca niesie ją przed sobą, a z rany kapie krew. */
  private moveSoreHand(phase: Phase, outfit: Outfit, dt: number, time: number, scale: number, light: number): void {
    const { front, camera } = this
    const calm = outfit.holes.left && !this.blade && (phase.name === 'explore' || phase.name === 'walk' || phase.name === 'gust')
    this.sore += ((calm ? 1 : 0) - this.sore) * (1 - Math.exp(-dt * 7))
    if (this.sore < 0.02) return
    const flinch = this.flinch()
    const x = front.width * 0.3 - camera.stride * scale + flinch.side * scale
    const y = front.height * (1.34 - this.sore * 0.68) + (Math.sin(time * 1.7 + 1) * 0.8 + Math.abs(camera.stride) * 2.4 + flinch.drop) * scale
    drawFreeHand(front, { x, y, scale, seed: 29, light, sun: [0.6, 0.5, 0.62] }, outfit, 0.3 + Math.sin(time * 9) * 0.02)
    const b = new Brush(front, { x, y, scale, seed: 59 })
    for (let i = 0; i < 2; i++) {
      const age = fract(time * 0.6 + i * 0.5)
      b.ellipse(-15, -24 - age * age * 60, 0.8, 1.3, { ramp: BLOOD }, 0.2)
    }
  }

  /** Laska Łowcy: stuka o ziemię razem ze sztywną nogą, a w walce i przy innych zajęciach ręki znika pod płaszczem. */
  private moveCane(phase: Phase, outfit: Outfit, dt: number, time: number, scale: number, light: number): void {
    const { front, camera } = this
    const calm = !outfit.holes.left && !this.blade && (phase.name === 'explore' || phase.name === 'walk' || phase.name === 'gust' || phase.name === 'retreat')
    this.prop += ((calm ? 1 : 0) - this.prop) * (1 - Math.exp(-dt * 7))
    if (this.prop < 0.02) return
    const swing = Math.max(0, -camera.stride)
    const press = Math.max(0, camera.stride)
    const flinch = this.flinch()
    drawCaneHand(
      front,
      {
        x: front.width * 0.25 + (swing * 5 - press * 2) * scale + flinch.side * scale,
        y: front.height * (1.34 - this.prop * 0.56) + (press * 6 - swing * 5 + Math.sin(time * 1.7 + 1) * 0.7 + flinch.drop) * scale,
        scale,
        seed: 39,
        light,
        turn: 0.06 - swing * 0.14 + press * 0.05,
        sun: [0.6, 0.5, 0.62],
      },
      outfit,
    )
  }

  /** Miejsce na ekranie, w którym widać punkt podłogi albo coś nad nią. */
  private screenOf(x: number, y: number, h: number): { x: number; y: number; scale: number } {
    const { eye, rays } = this
    const z = Math.max(0.1, rays.depthOf(x, y))
    return {
      x: eye.center + (eye.focal * rays.sideOf(x, y)) / z,
      y: eye.horizon + (eye.focal * (eye.h - h)) / z,
      scale: eye.focal / z,
    }
  }

  /** Lewa ręka sięga po przedmiot, unosi go i wsuwa do kieszeni płaszcza albo za pas. */
  private drawPickingHand(state: GameState, outfit: Outfit, item: ItemKind, elapsed: number, coat: BrushOptions, scale: number, light: number): void {
    const { front } = this
    const { width, height } = front
    const { cell } = currentPlayer(state)
    const [sideways, deeper] = ITEM_SPOTS[Math.max(0, currentTile(state).items.indexOf(item)) % ITEM_SPOTS.length]
    const floor = this.screenOf(cell.x + sideways, cell.y + deeper, 0.02)
    const away = { x: width * 0.16, y: height * 1.35 }
    const shown = { x: width * 0.45, y: height * 0.56 }
    const pocket = { x: coat.x + POCKET.x * scale, y: coat.y - POCKET.y * scale }
    const above = { x: pocket.x - 6 * scale, y: pocket.y - 16 * scale }
    const inside = { x: pocket.x + 3 * scale, y: pocket.y + 9 * scale }
    const move = (from: { x: number; y: number }, to: { x: number; y: number }, t: number) => {
      const s = smooth(t)
      return { x: mix(from.x, to.x, s), y: mix(from.y, to.y, s) }
    }
    const { grab, lifted, pocket: arrive, stowed } = PICKUP
    let at
    if (elapsed < grab) at = move(away, floor, elapsed / (grab - 130))
    else if (elapsed < lifted) at = move(floor, shown, (elapsed - grab) / (lifted - grab - 120))
    else if (elapsed < arrive) at = move(shown, above, (elapsed - lifted - 90) / (arrive - lifted - 90))
    else if (elapsed < stowed) at = move(above, inside, (elapsed - arrive) / (stowed - arrive))
    else at = move(inside, away, (elapsed - stowed) / 330)

    const holding = elapsed > grab - 90 && elapsed < stowed
    const grip = elapsed < grab ? smooth((elapsed - grab + 130) / 130) : elapsed < stowed ? 1 : 1 - smooth((elapsed - stowed) / 150)
    const { tiles, width: long } = ITEM_SIZE[item]
    const full = isWeapon(item) ? 0.72 : 1.35
    const grown = mix((floor.scale * tiles) / long, full * scale, smooth((elapsed - grab) / 380))
    const swing = elapsed > lifted ? mix(-0.35, -1.45, smooth((elapsed - lifted) / 500)) : mix(0, -0.35, smooth((elapsed - grab) / 300))
    drawFreeHand(front, { ...at, scale, seed: 29, light }, outfit, grip, (m) => {
      const size = grown / scale
      if (holding) m.along([5 * size, -3 * size, 0], [0, 1, 0], [0, 0, 1], () => layItem(m, item, swing), size)
    })
    const shine = (elapsed - lifted + 160) / 260
    if (shine > 0 && shine < 1) drawSparkle(front, at.x - 2 * grown, at.y - 5 * grown, scale * 2.4 * Math.sin(shine * Math.PI))
  }

  /** Lewa ręka nabiera wody ze źródła (albo dotyka kręgu na starcie) i unosi ją do ust. */
  private drawSippingHand(state: GameState, outfit: Outfit, elapsed: number, scale: number, light: number): void {
    const { front } = this
    const { width, height } = front
    const { cell } = currentPlayer(state)
    const water = this.screenOf(cell.x, cell.y, isStart(cell) ? 0.01 : WATER_LEVEL)
    const away = { x: width * 0.16, y: height * 1.35 }
    const dip = { x: water.x - 12 * scale, y: water.y + 3 * scale }
    const mouth = { x: width * 0.47, y: height * 1.02 }
    const move = (from: { x: number; y: number }, to: { x: number; y: number }, t: number) => {
      const s = smooth(t)
      return { x: mix(from.x, to.x, s), y: mix(from.y, to.y, s) }
    }
    const at =
      elapsed < SIP.dip
        ? move(away, dip, elapsed / (SIP.dip - 110))
        : elapsed < SIP.mouth
          ? move(dip, mouth, (elapsed - SIP.dip - 60) / (SIP.mouth - SIP.dip - 60))
          : move(mouth, away, (elapsed - SIP.mouth - 80) / (SIP.done - SIP.mouth))
    const grip = 0.35 + 0.45 * smooth((elapsed - SIP.dip + 120) / 160)
    drawFreeHand(front, { ...at, scale, seed: 29, light }, outfit, grip)
    if (elapsed < SIP.dip || elapsed > SIP.mouth) return
    // Krople kapią z dłoni.
    for (let i = 0; i < 14; i++) {
      const age = fract(elapsed / 420 + hash2(i, 97))
      const colors = isStart(cell) ? undefined : WATER_MOTES
      drawEmber(front, at.x + (hash2(i, 98) - 0.4) * 13 * scale, at.y + (age * 20 - 4) * scale, scale * 1.4, age, colors)
    }
  }

  /** Lewa ręka wkłada klucz do zamka i przekręca go. */
  private drawKeyHand(state: GameState, outfit: Outfit, elapsed: number, scale: number, light: number): void {
    const { front } = this
    const { width, height } = front
    const { cell } = currentPlayer(state)
    const chest = this.screenOf(cell.x, cell.y, 0)
    const unit = (chest.scale * 0.25) / CHEST_WIDTH
    const lock = { x: chest.x - 3 * scale, y: chest.y - 11 * unit }
    const away = { x: width * 0.16, y: height * 1.35 }
    const leaving = state.phase.name === 'chestOpen'
    const s = leaving ? 1 - smooth(elapsed / 400) : smooth(elapsed / UNLOCK_REACH)
    const turn = leaving ? 1 : smooth((elapsed - UNLOCK_REACH - 60) / 330)
    const at = { x: mix(away.x, lock.x, s), y: mix(away.y, lock.y, s) }
    drawFreeHand(front, { ...at, scale, seed: 29, light }, outfit, 1, (m) => {
      if (!leaving) m.within([5, -4, 0], [0, 0, 0], () => layItem(m, 'key', 0.25 - turn * 1.5))
    })
  }
}

/** Tak ciemno jest w podglądzie cudzej tury: wzrok oka zawsze jest trochę przyzwyczajony do mroku. */
const WATCH_NIGHT = 0.45

/** Ręka goni swój cel: płynnie albo dokładnie, gdy ruch ma już własne tempo. */
function follow(pose: BladePose, target: BladePose & { quick: boolean }, dt: number): void {
  const rate = target.quick ? 1 : 1 - Math.exp(-dt * 11)
  pose.x += (target.x - pose.x) * rate
  pose.y += (target.y - pose.y) * rate
  pose.turn += (target.turn - pose.turn) * rate
  pose.lean = mix(pose.lean ?? LEAN, target.lean ?? LEAN, rate)
}

/** Szybkość machania skrzydłami, w radianach na sekundę. */
const FLAPS = 13

/** Kiedy w miejsce rąk wyrastają skrzydła i kiedy po lądowaniu ręce wracają (w ms od początku etapu). */
const WINGS = { grown: 280, gone: 620 } as const

/** Czy gracz jest teraz nietoperzem i nie ma rąk. */
const isWinged = (phase: Phase, elapsed: number): boolean => (phase.name === 'batFlight' && elapsed > WINGS.grown) || (phase.name === 'batLand' && elapsed < WINGS.gone) || (phase.name === 'glide' && elapsed > WINGS.grown) || (phase.name === 'scout' && elapsed > WINGS.grown && elapsed < DURATION.scout - 250)

/** Rozbłysk kręgu albo źródła, gdy gracz z nich korzysta (0–1). */
function flareOf(phase: Phase, elapsed: number): number {
  if (phase.name === 'batLand') return Math.sin(clamp01(elapsed / DURATION.batLand) * Math.PI)
  return phase.name === 'relight' || phase.name === 'heal' ? Math.sin(clamp01(elapsed / DURATION[phase.name]) * Math.PI) : 0
}

/** Światło Szamanki: pole, na którym je wzbudziła, i jak mocno już świeci (0–1). */
function magicOf(state: GameState, elapsed: number): { cell: Cell; level: number } | null {
  if (state.glow) return { cell: state.glow, level: 1 }
  if (state.phase.name !== 'glow' || elapsed < CAST.burst) return null
  return { cell: currentPlayer(state).cell, level: smooth((elapsed - CAST.burst) / (CAST.spread - CAST.burst)) }
}

/** Jak mocno pali się świeca aktywnego gracza: 0 – zgaszona, 1 – normalnie. */
function flameLevel(state: GameState, elapsed: number, time: number): number {
  const { phase } = state
  if (phase.name === 'gust') {
    if (elapsed >= GUST.dies + 130) return 0
    const pressed = smooth((elapsed - GUST.bends) / (GUST.dies - GUST.bends))
    const flutter = 1 - pressed * (0.45 + wave(time * 17, 12) * 0.3)
    return flutter * (1 - clamp01((elapsed - GUST.dies) / 130))
  }
  if (phase.name === 'relight') {
    const t = (elapsed - RELIGHT.lit) / 260
    // Knot chwyta ogień z krótkim rozbłyskiem.
    return t <= 0 ? 0 : t < 1 ? smooth(t) * 1.35 : 1 + 0.35 * (1 - smooth((t - 1) / 2))
  }
  // Bestia widzi w ciemności, więc świeca nie jest jej potrzebna.
  if (bodyAt(state, elapsed) === 'bestia') return 0.75
  // Czerwona energia nietoperza rozświetla drogę także temu, komu zgasła świeca.
  const own = currentPlayer(state).candle ? 1 : 0
  return phase.name === 'batFlight' ? Math.max(own, 0.8 * smooth(elapsed / DURATION.batMorph)) : own
}

/** Siła wiatru na ekranie: pełna przy podmuchu, a w wietrznej komnacie lekki przeciąg. */
function galeOf(state: GameState, elapsed: number): number {
  const { phase } = state
  if (phase.name === 'gust') return smooth(elapsed / 420) * (1 - 0.85 * smooth((elapsed - 1500) / 850))
  return currentTile(state).windy && phase.name !== 'walk' ? 0.15 : 0
}

import { cellKey, DIRS, sameCell, tileAt } from '../game/dungeon.ts'
import { currentPlayer } from '../game/reducer.ts'
import type { Cell, GameState, PhaseName, Tile, Tiles } from '../game/types.ts'
import { EYE, FOCAL, isDuel, MORPH, type Camera } from './camera.ts'
import { bearingTo, distance, standingPlace, thresholdOf, turnBetween, vectorOf } from './gaze.ts'
import { CEILING, clearance, geometryOf } from './geometry.ts'

/** Ułamek wysokości obrazu, na którym leży horyzont, gdy patrzy się prosto przed siebie. */
export const HORIZON = 0.32

/**
 * Jak lata oko: `lens` – patrzymy przez nie na cudzą turę, więc wisi wysoko i do nowej komnaty trafia od razu;
 * `drone` – oglądamy je z zewnątrz, więc trzyma się niżej, żeby gracz je widział, i wlatuje przez próg.
 */
export type Flight = 'lens' | 'drone'

/** `focal` podglądu jest krótsza niż ludzkich oczu, więc mieści się w nim cała komnata. */
export const STYLE = {
  lens: { far: 0.7, low: 0.5, steep: 1.3, roof: 0.09, glide: 1.7, focal: 0.6 },
  drone: { far: 0.62, low: 0.42, steep: 0.3, roof: 0.1, glide: 2.4, focal: FOCAL },
} as const
const TOGETHER: ReadonlySet<PhaseName> = new Set<PhaseName>(['event', 'foeDead', 'trophy', 'unlock', 'chestOpen', 'maul', 'loot'])
/** Największa szybkość oka, w płytkach na sekundę. */
const DRIFT = { lens: 0.4, drone: 0.7 } as const
/** O tyle lepsze musi być nowe miejsce, żeby oko się do niego przeniosło. */
const LAZY = 0.42
/** Tyle nad podłogą jest to, na co patrzy: pierś gracza. */
const CHEST = 0.17
/** Tyle płytek za nietoperzem leci oko. */
const TRAIL = 0.62

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const ease = (dt: number, rate: number): number => 1 - Math.exp(-dt * rate)

/** Miejsca, w których oko może zawisnąć: w komnacie wzdłuż ścian, a w korytarzu w odnogach. */
function perchesOf(tile: Tile): Cell[] {
  if (tile.kind === 'corridor') {
    return DIRS.filter((dir) => tile.exits[dir]).map((dir) => {
      const { x, y } = vectorOf(dir)
      return { x: tile.x + x * 0.4, y: tile.y + y * 0.42 }
    })
  }
  return [[-1, -1], [0, -1.12], [1, -1], [1.12, 0], [1, 1], [0, 1.12], [-1, 1], [-1.12, 0]].map(([x, y]) => ({ x: tile.x + x * 0.37, y: tile.y + y * 0.37 }))
}

/** Latające oko: unosi się pod sklepieniem płytki, na której jest gracz mający turę, i powoli za nim wodzi. */
export class Spectator {
  x = 0
  y = 0
  h = 0.6
  yaw = 0
  /** Pochylenie w dół, w ułamku wysokości obrazu. */
  tilt = 0
  /** To samo pochylenie jako kąt: dla tych, którzy patrzą na oko. */
  pitch = 0

  private cell = ''
  private perch: Cell = { x: 0, y: 0 }
  private look: Cell & { h: number } = { x: 0, y: 0, h: CHEST }
  private chasing = false
  private last = -1

  /** `near` od 0 do 1: jak blisko oczu lecącego nietoperza jest już kamera. */
  update(state: GameState, camera: Camera, flight: Flight, elapsed: number, dt: number, time: number, near = 0): void {
    const style = STYLE[flight]
    const { tiles } = state
    const { self } = camera
    const cell: Cell = { x: Math.round(self.x), y: Math.round(self.y) }
    const tile = tileAt(tiles, cell) ?? tileAt(tiles, currentPlayer(state).cell)!
    /** Coś się dzieje na środku płytki, więc w kadrze musi być i gracz, i ten środek. */
    const fighting = isDuel(state.phase) || TOGETHER.has(state.phase.name)
    const chase = camera.trail(state, elapsed, TRAIL * (1 - near))
    // Po powrocie do tego widoku oko pojawia się od razu na miejscu.
    const lost = time - this.last > 0.4
    this.last = time

    /** Miejsca, w których zaraz będzie gracz: tam oko nie może wisieć, bo zobaczyłoby z bliska jego czapkę. */
    const busy = pathOf(state, tile, self)
    // Ani zza pleców tego, kto stoi obok i czeka.
    for (const { pose } of camera.others) if (pose.cell === cellKey(tile)) busy.push(pose)
    const middle = fighting ? { x: (self.x + tile.x) / 2, y: (self.y + tile.y) / 2, h: 0.2 } : { x: self.x, y: self.y, h: state.phase.name === 'batFlight' || state.phase.name === 'glide' ? CHEST + (EYE - CHEST) * clamp01(elapsed / MORPH.grown) : currentPlayer(state).downed ? 0.06 : CHEST }
    if (chase) {
      this.chasing = true
      this.cell = ''
      const rate = lost ? 1 : ease(dt, 6 + 40 * near)
      this.x += (chase.x - this.x) * rate
      this.y += (chase.y - this.y) * rate
      this.h += (0.42 + (camera.eye - 0.42) * near - this.h) * rate
    } else {
      const key = cellKey(tile)
      const moved = key !== this.cell
      let snap = lost || (moved && (flight === 'lens' || this.cell === ''))
      if (moved) {
        this.perch = bestPerch(tiles, tile, self, busy, camera.front, null, style.far, fighting, flight)
        if (!snap) this.enter(tile)
        this.cell = key
      } else this.perch = bestPerch(tiles, tile, self, busy, camera.front, this.perch, style.far, fighting, flight)
      this.chasing = false
      // Droga nad samą głową gracza pokazałaby z bliska jego czapkę, więc wtedy oko od razu jest po drugiej stronie.
      if (!snap && flight === 'lens' && passes(this, this.perch, self)) snap = true
      const rate = snap ? 1 : ease(dt, style.glide)
      // Oko płynie powoli: tak, żeby dało się śledzić każdy krok.
      const left = distance(this, this.perch)
      const part = snap || left < 0.001 ? 1 : Math.min(rate, (DRIFT[flight] * dt) / left)
      this.x += (this.perch.x - this.x) * part
      this.y += (this.perch.y - this.y) * part
      // Im bliżej jest gracz, tym niżej schodzi oko: prosto z góry widać by było tylko czubek głowy.
      const high = Math.min(CEILING[tile.kind] - style.roof, flight === 'lens' ? Math.max(style.low, middle.h + distance(this, middle) * style.steep) : Math.max(style.low, EYE + distance(this, self) * style.steep))
      this.h += (high - this.h) * rate
      if (snap) this.look = { ...middle }
    }
    const turn = this.chasing ? 1 : ease(dt, 5)
    this.look = { x: this.look.x + (middle.x - this.look.x) * turn, y: this.look.y + (middle.y - this.look.y) * turn, h: this.look.h + (middle.h - this.look.h) * turn }

    const goal = bearingTo(this, this.look)
    this.yaw = snapYaw(this.yaw, goal, lost ? 1 : Math.max(turn, 0.5))
    const away = Math.max(0.24, distance(this, this.look))
    // Panel na dole zasłania w walce trochę obrazu, więc patrzymy odrobinę niżej.
    this.tilt = HORIZON + (style.focal * (this.h - this.look.h)) / away - (fighting ? 0.42 : 0.47)
    this.pitch = Math.atan2(this.h - this.look.h, away)
  }

  /** Oko widziane z zewnątrz wlatuje za graczem przez próg, zamiast pojawić się znikąd. */
  private enter(tile: Tile): void {
    const from = DIRS.find((dir) => {
      const { x, y } = vectorOf(dir)
      return sameCell({ x: Math.round(this.x), y: Math.round(this.y) }, { x: tile.x + x, y: tile.y + y })
    })
    if (from === undefined) return
    const door = thresholdOf(tile, from)
    this.x = door.x
    this.y = door.y
    this.h = 0.34
  }
}

const snapYaw = (from: number, to: number, rate: number): number => from + turnBetween(from, to) * rate

/** Najbliższe miejsce, które nie wchodzi w mury płytki. */
function inside(tile: Tile, { x, y }: Cell): Cell {
  const keep = (v: number, middle: number): number => Math.max(middle - 0.4, Math.min(middle + 0.4, v))
  return { x: keep(x, tile.x), y: keep(y, tile.y) }
}

/** Czy droga z jednego miejsca do drugiego prowadzi tuż obok gracza. */
function passes(from: Cell, to: Cell, subject: Cell): boolean {
  const [dx, dy] = [to.x - from.x, to.y - from.y]
  const long = dx * dx + dy * dy
  if (long < 0.04) return false
  const part = clamp01(((subject.x - from.x) * dx + (subject.y - from.y) * dy) / long)
  return part > 0.05 && part < 0.95 && distance({ x: from.x + dx * part, y: from.y + dy * part }, subject) < 0.24
}

/** Dokąd gracz teraz idzie albo za chwilę pójdzie, w obrębie tej płytki. */
function pathOf({ phase, players, current }: GameState, tile: Tile, self: Cell): Cell[] {
  if (isDuel(phase)) return []
  const walking = phase.name === 'walk' || phase.name === 'crawl' || phase.name === 'retreat'
  if (walking && !(phase.name === 'retreat' ? sameCell(phase.path[phase.step], tile) : sameCell(phase.from, tile))) return [standingPlace(tile, phase.dir)]
  const { x, y } = vectorOf(walking ? phase.dir : players[current].dir)
  return [0.25, 0.5].map((far) => ({ x: tile.x + x * far, y: tile.y + y * far })).filter((spot) => distance(spot, self) > 0.05)
}

function bestPerch(tiles: Tiles, tile: Tile, subject: Cell, busy: readonly Cell[], front: number, current: Cell | null, far: number, fighting: boolean, flight: Flight): Cell {
  const { walls } = geometryOf(tiles, tile)
  const seen = (from: Cell, to: Cell): boolean => {
    const away = distance(from, to)
    return away < 0.01 || clearance(walls, from.x, from.y, (to.x - from.x) / away, (to.y - from.y) / away) >= away - 0.02
  }
  const worth = (spot: Cell): number => {
    const away = distance(spot, subject)
    const side = turnBetween(front, bearingTo(subject, spot))
    // W walce muszą się zmieścić obie strony, więc liczy się odległość od bliższej.
    const near = fighting ? Math.min(away, distance(spot, tile)) : 0
    let score = (fighting ? Math.min(0.56, near) * 7 : -((away - far) ** 2) * 4) - (away < 0.3 ? 2 : 0) - (seen(spot, subject) ? 0 : 5)
    // Zeber jest wielki, a przejścia zasłaniają pióra, więc jego walkę widać dobrze tylko z rogów komnaty.
    if (fighting && flight === 'lens' && tile.monster?.kind === 'zeber' && Math.min(Math.abs(spot.x - tile.x), Math.abs(spot.y - tile.y)) < 0.1) score -= 3
    // Podgląd patrzy trochę z boku, żeby nikt nie zasłaniał drugiego. Oko, na które patrzy gracz, zagląda zza potwora.
    if (fighting) score += flight === 'lens' ? Math.abs(Math.sin(side)) * 0.5 : Math.cos(side) * 1.4
    else score += Math.cos(side) * (flight === 'lens' ? 0.12 : 0.6)
    if (flight === 'lens') for (const place of busy) score -= clamp01((0.45 - distance(spot, place)) / 0.3) * 1.5
    if (tile.monster || tile.chest) score -= clamp01((0.55 - distance(spot, tile)) / 0.3) * 2
    return score
  }
  // Oko, na które patrzy gracz, trzyma się przed nim, trochę z boku; w walce zagląda potworowi przez ramię.
  const ahead = [-0.34, 0.34].map((aside) => inside(tile, { x: subject.x + Math.sin(front + aside) * 0.66, y: subject.y - Math.cos(front + aside) * 0.66 }))
  const spots = flight === 'lens' ? perchesOf(tile) : fighting ? ahead : tile.kind === 'chamber' ? [...ahead, ...perchesOf(tile)] : perchesOf(tile)
  const best = spots.reduce((a, b) => (worth(b) > worth(a) ? b : a))
  return current && worth(best) < worth(current) + LAZY ? current : best
}

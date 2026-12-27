import { tileAt } from '../game/dungeon.ts'
import { currentPlayer, isCombat } from '../game/reducer.ts'
import type { Cell, Dir, GameState } from '../game/types.ts'
import { DURATION } from '../game/config.ts'

export const EYE = 0.27
const QUARTER = Math.PI / 2
/** Ile czasu nowa płytka „napsikuje się" w ciemności, zanim gracz na nią ruszy. */
export const REVEAL_MS = 480

/** Kolejne chwile podnoszenia przedmiotu, w ms od początku etapu. */
export const PICKUP = { grab: 620, lifted: 1080, pocket: 1720, stowed: 1980 } as const
/** Podmuch: kiedy płomień się kładzie, a kiedy gaśnie (w ms od początku etapu). */
export const GUST = { bends: 260, dies: 1050 } as const
/** Zapalanie świecy: kiedy ręka sięga kręgu i kiedy knot chwyta ogień. */
export const RELIGHT = { reach: 620, lit: 1050 } as const
/** Tyle trwa sięgnięcie kluczem do zamka skrzyni. */
export const UNLOCK_REACH = 620

/** Szybkość obracania głowy: im mniej, tym wolniej. */
const TURN_RATE = 6.5

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
export const smooth = (t: number): number => {
  const c = clamp01(t)
  return c * c * (3 - 2 * c)
}
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/** Postęp marszu 0–1 (na nową płytkę gracz rusza dopiero, gdy ta się pojawi). */
export function walkProgress(placed: boolean, elapsed: number): number {
  return placed ? smooth((elapsed - REVEAL_MS) / (DURATION.walkNewTile - REVEAL_MS)) : smooth(elapsed / DURATION.walk)
}

/** Oczy aktywnego gracza. Wygładza obroty, marsz, uniki i upadek. */
export class Camera {
  x = 0
  y = 0
  yaw = 0
  eye = EYE
  roll = 0
  /** Pochylenie głowy w dół, w ułamku wysokości obrazu. */
  tilt = 0
  /** Przechylenie głowy na bok, gdy gracz zagląda do kieszeni. */
  private lean = 0
  /** Faza kroków – kołysze dłonią ze świecą. */
  stride = 0
  private targetYaw = 0
  private dir: Dir = 0
  private owner = -1
  private drag: { from: number } | null = null

  /** Kierunek świata najbliższy temu, w którym teraz patrzymy. */
  facing(): Dir {
    return (((Math.round(this.yaw / QUARTER) % 4) + 4) % 4) as Dir
  }

  startDrag(): void {
    this.drag = { from: this.yaw }
  }

  dragTo(angle: number): Dir {
    if (this.drag) this.yaw = this.drag.from + angle
    return this.facing()
  }

  endDrag(): void {
    this.drag = null
    this.targetYaw = Math.round(this.yaw / QUARTER) * QUARTER
  }

  update(state: GameState, elapsed: number, dt: number, time: number): void {
    const player = currentPlayer(state)
    const { phase } = state
    if (this.drag && phase.name !== 'explore' && phase.name !== 'walk') this.endDrag()

    if (this.owner !== state.current) {
      this.owner = state.current
      this.drag = null
      this.yaw = this.targetYaw = player.dir * QUARTER
    } else if (player.dir !== this.dir) {
      const steps = (((player.dir - this.dir) % 4) + 4) % 4
      this.targetYaw += (steps === 3 ? -1 : steps) * QUARTER
    }
    this.dir = player.dir
    if (!this.drag) this.yaw += (this.targetYaw - this.yaw) * (1 - Math.exp(-dt * TURN_RATE))

    // W walce patrzymy odrobinę niżej, żeby panel nie zasłaniał szczura.
    let look = isCombat(phase) ? 0.11 : phase.name === 'unlock' ? 0.09 : 0
    let lean = 0
    if (phase.name === 'relight') look = elapsed < RELIGHT.lit + 250 ? 0.27 : 0
    if (phase.name === 'pickup') {
      if (elapsed < PICKUP.grab) look = 0.24
      else if (elapsed < PICKUP.lifted) look = 0.08
      else if (elapsed < PICKUP.stowed + 120) {
        look = 0.36
        lean = -0.08
      }
    }
    this.tilt += (look - this.tilt) * (1 - Math.exp(-dt * 6.5))
    this.lean += (lean - this.lean) * (1 - Math.exp(-dt * 5))

    // Pozycja: środek płytki, a w marszu – między płytkami.
    let x = player.cell.x
    let y = player.cell.y
    let back = this.pullBack(state, player.cell)
    let bob = 0
    let sway = 0
    let roll = 0
    let eye = EYE
    /** Wychylenie do przodu i nagłe ugięcie kolan w walce. */
    let lunge = 0
    let drop = 0
    this.stride = 0

    const walkBetween = (from: Cell, to: Cell, t: number, stagger: number) => {
      x = mix(from.x, to.x, t)
      y = mix(from.y, to.y, t)
      back = mix(this.pullBack(state, from), this.pullBack(state, to), t)
      this.stride = Math.sin(t * Math.PI * 2)
      bob = -Math.abs(this.stride) * 0.014 * stagger
      sway = this.stride * 0.008 * stagger
      roll = this.stride * 0.012 * stagger
    }

    switch (phase.name) {
      case 'title':
        this.yaw = this.targetYaw + Math.sin(time * 0.35) * 0.1
        break
      case 'walk':
        walkBetween(phase.from, phase.to, walkProgress(phase.placed, elapsed), 1)
        break
      case 'retreat':
        walkBetween(phase.path[phase.step], phase.path[phase.step + 1], elapsed / DURATION.retreatStep, 3)
        eye -= 0.05
        break
      case 'dodgeResult':
        if (phase.outcome === 'dodged') {
          const duck = Math.sin(clamp01(elapsed / DURATION.dodgeResult) * Math.PI) * (phase.attack % 2 ? 1 : -1)
          sway = duck * 0.13
          roll = duck * 0.14
        }
        break
      case 'playerStrike': {
        // Wykrok razem z cięciem.
        const t = clamp01(elapsed / DURATION.playerStrike)
        lunge = smooth((t - 0.4) / 0.6) * 0.045 - smooth(t / 0.4) * 0.015
        roll = (smooth((t - 0.4) / 0.6) * 0.035 - Math.sin(clamp01(t / 0.6) * Math.PI) * 0.02) * -1
        break
      }
      case 'playerHit': {
        const force = 0.5 + phase.face / 6
        lunge = 0.03 * (1 - smooth(elapsed / 420))
        roll = -0.035 * (1 - smooth(elapsed / 380)) + Math.sin(elapsed * 0.08) * 0.012 * force * Math.max(0, 1 - elapsed / 260)
        break
      }
      case 'ratStrike':
        // Odruchowe cofnięcie się przed skokiem.
        lunge = -0.035 * smooth((elapsed / DURATION.ratStrike - 0.35) / 0.65)
        if (phase.face === 0) sway = -0.07 * smooth((elapsed / DURATION.ratStrike - 0.6) / 0.4)
        break
      case 'ratHit':
        if (phase.face > 0) {
          const shake = Math.max(0, 1 - elapsed / 520) * (0.7 + phase.face * 0.5)
          const jolt = Math.exp(-elapsed / 130)
          lunge = -0.035 * (1 - smooth(elapsed / 500)) - jolt * 0.05
          sway = Math.sin(elapsed * 0.062) * 0.016 * shake
          roll = jolt * 0.16 + Math.sin(elapsed * 0.047) * 0.03 * shake
          drop = jolt * 0.03
        } else {
          const back = 1 - smooth((elapsed - 260) / 500)
          lunge = -0.035 * back
          sway = -0.07 * back
          roll = -0.05 * Math.sin(clamp01(elapsed / 700) * Math.PI)
        }
        break
      case 'gust': {
        // Wiatr popycha gracza i szarpie głową.
        const force = Math.sin(clamp01(elapsed / DURATION.gust) * Math.PI)
        sway = (0.035 + Math.sin(elapsed * 0.013) * 0.012) * force
        roll = (-0.045 + Math.sin(elapsed * 0.017) * 0.015) * force
        break
      }
      case 'panic': {
        const shake = Math.max(0, 1 - elapsed / 900)
        sway = Math.sin(elapsed * 0.05) * 0.02 * shake
        roll = Math.sin(elapsed * 0.037) * 0.05 * shake
        break
      }
      case 'fall': {
        const t = clamp01(elapsed / (DURATION.fall * 0.62))
        eye = mix(EYE - 0.05, LYING_EYE, t * t)
        roll = LYING_ROLL * t * t
        break
      }
    }
    if (player.downed && phase.name !== 'fall') {
      eye = LYING_EYE + Math.sin(time * 1.6) * 0.004
      roll = LYING_ROLL + Math.sin(time * 0.8) * 0.015
      back = Math.min(back, 0.3)
    }

    const fx = Math.sin(this.yaw)
    const fy = -Math.cos(this.yaw)
    // Za plecami jest ściana: cofnięcie w walce nie może wejść w mur.
    const behind = lunge === 0 ? back : Math.min(0.435, back - lunge)
    this.x = x - fx * behind - fy * sway
    this.y = y - fy * behind + fx * sway
    this.eye = eye + bob - drop
    this.roll = Math.abs(this.lean) > 0.002 ? roll + this.lean : roll
  }

  /**
   * O ile cofnąć oko od środka płytki, żeby więcej widzieć. W komnacie – pod
   * ścianę. W korytarzu – w głąb przejścia za plecami, o ile jakieś tam jest.
   */
  private pullBack(state: GameState, cell: Cell): number {
    const tile = tileAt(state.tiles, cell)!
    if (tile.kind === 'chamber') return 0.4
    const behind = (quarter: number) => (tile.exits[(((quarter + 2) % 4) + 4) % 4] ? 0.36 : 0.14)
    const quarter = Math.floor(this.yaw / QUARTER)
    const wanted = mix(behind(quarter), behind(quarter + 1), smooth(this.yaw / QUARTER - quarter))
    // Przy patrzeniu na ukos nie wolno wycofać się w róg muru.
    return Math.min(wanted, 0.185 / Math.max(0.01, Math.min(Math.abs(Math.sin(this.yaw)), Math.abs(Math.cos(this.yaw)))))
  }
}

const LYING_EYE = 0.075
const LYING_ROLL = 1.18

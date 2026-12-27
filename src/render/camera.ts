import { tileAt } from '../game/dungeon.ts'
import { currentPlayer, isCombat } from '../game/reducer.ts'
import type { Cell, Dir, GameState } from '../game/types.ts'
import { DURATION } from '../game/config.ts'

export const EYE = 0.27
const QUARTER = Math.PI / 2
/** Ile czasu nowa płytka „napsikuje się" w ciemności, zanim gracz na nią ruszy. */
export const REVEAL_MS = 480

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
  /** O ile (w ułamku wysokości) podnieść obraz, żeby panel walki nie zasłaniał szczura. */
  tilt = 0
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
    if (!this.drag) this.yaw += (this.targetYaw - this.yaw) * (1 - Math.exp(-dt * 12))
    this.tilt += ((isCombat(phase) ? 0.11 : 0) - this.tilt) * (1 - Math.exp(-dt * 6))

    // Pozycja: środek płytki, a w marszu – między płytkami.
    let x = player.cell.x
    let y = player.cell.y
    let back = this.pullBack(state, player.cell)
    let bob = 0
    let sway = 0
    let roll = 0
    let eye = EYE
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
          const lean = Math.sin(clamp01(elapsed / DURATION.dodgeResult) * Math.PI) * (phase.attack % 2 ? 1 : -1)
          sway = lean * 0.13
          roll = lean * 0.14
        }
        break
      case 'ratHit':
        if (phase.face > 0) {
          const shake = Math.max(0, 1 - elapsed / 450) * phase.face
          sway = Math.sin(elapsed * 0.09) * 0.014 * shake
          roll = Math.sin(elapsed * 0.071) * 0.03 * shake
        }
        break
      case 'fall': {
        const t = clamp01(elapsed / (DURATION.fall * 0.62))
        const drop = t * t
        eye = mix(EYE - 0.05, LYING_EYE, drop)
        roll = LYING_ROLL * drop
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
    this.x = x - fx * back - fy * sway
    this.y = y - fy * back + fx * sway
    this.eye = eye + bob
    this.roll = roll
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
    return mix(behind(quarter), behind(quarter + 1), smooth(this.yaw / QUARTER - quarter))
  }
}

const LYING_EYE = 0.075
const LYING_ROLL = 1.18

import { DURATION } from '../game/config.ts'
import { bestWeapon, currentPlayer, isGhost } from '../game/reducer.ts'
import type { GameState, PlayerIndex, WeaponKind } from '../game/types.ts'
import { forceOf, isDuel, MORPH, PICKUP, risingAt, SIP, smooth, STRIDE } from './camera.ts'
import type { Stance } from './figures.ts'
import { dodgeMove, dodgeOf, fallPose, hurtPose, risePose, type BodyPose } from './poses.ts'

// Gracz oglądany z zewnątrz: co robi jego ciało, gdy ktoś inny patrzy na jego turę.

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
/** Od zera do jedynki i z powrotem. */
const arc = (t: number): number => Math.sin(clamp01(t) * Math.PI)

export interface Act {
  /** Przesunięcie w stronę, w którą patrzy, i w prawo, w płytkach lochu. */
  ahead: number
  side: number
  lift: number
  /** Przewrót na bok, w radianach. */
  turn: number
  stretch: readonly [number, number]
  stance: Stance
  /** Ułożenie ciała przy upadku, wstawaniu, uniku i po ciosie. */
  pose: BodyPose | null
  /** Obrót wokół własnej osi. */
  twist: number
  /** Wymach nóg: od −1 do 1. */
  stride: number
  /** Broń w ręce i przebieg cięcia: 0 – czeka, 1 – po ciosie. Czarna dama ma same pazury. */
  blade: { kind: WeaponKind | 'knife' | 'claws'; swing: number } | null
  hurt: boolean
  /** 0–1: ile ciała widać. */
  solid: number
}

/** Kiedy po lądowaniu ciało wraca z kłębu dymu. */
const BACK = 560

/** Kto nie ma tury, też wstaje na początku gry i obrywa czarem śmierci; null – po prostu stoi albo leży. */
export function bystanderPose({ phase, players }: GameState, index: PlayerIndex, elapsed: number): BodyPose | null {
  // Budzi się chwilę po tym, kto gra.
  if (phase.name === 'wake') return risePose(risingAt(phase, elapsed - 250)!)
  if (phase.name !== 'curseStrike' || phase.victim !== index) return null
  return players[index].downed ? fallPose((elapsed - 300) / DURATION.fall) : elapsed < 300 ? null : hurtPose(elapsed - 300, 1, 1)
}

export function actOf(state: GameState, elapsed: number, steps: number): Act {
  const player = currentPlayer(state)
  const { phase } = state
  const act: Act = { ahead: 0, side: 0, lift: 0, turn: 0, stretch: [1, 1], stance: player.downed ? 'lying' : 'idle', pose: null, twist: 0, stride: 0, blade: null, hurt: false, solid: 1 }
  if (isDuel(phase)) act.blade = { kind: isGhost(player) ? 'claws' : (bestWeapon(player.weapons) ?? 'knife'), swing: 0 }
  switch (phase.name) {
    case 'explore':
    case 'walk':
    case 'retreat':
      if (isGhost(player)) break
      act.stride = Math.sin((steps / STRIDE) * Math.PI * 2)
      act.lift = Math.abs(act.stride) * 0.008
      act.turn = act.stride * 0.05
      break
    case 'crawl':
      act.side = Math.sin((elapsed / DURATION.crawl) * Math.PI * 6) * 0.015
      break
    case 'event':
      // Na widok potwora odskakuje.
      if (phase.event === 'monster') act.ahead = -0.05 * arc((elapsed - 420) / 420)
      else act.lift = 0.03 * arc((elapsed - 250) / 350)
      break
    case 'dodgeResult':
      if (phase.outcome === 'dodged') {
        const { kind, way } = dodgeOf(player.hero, phase.attack)
        Object.assign(act, dodgeMove(player.hero, kind, way, clamp01(elapsed / DURATION.dodgeResult)))
      } else {
        act.pose = hurtPose(elapsed, 0.45, phase.attack % 2 ? 1 : -1)
        act.ahead = -0.05 * smooth(elapsed / 160)
        act.hurt = elapsed < 120
      }
      break
    case 'playerStrike': {
      const t = elapsed / DURATION.playerStrike
      act.ahead = smooth((t - 0.35) / 0.6) * 0.1 - smooth(t / 0.35) * 0.02
      act.blade!.swing = smooth((t - 0.3) / 0.65)
      break
    }
    case 'playerHit':
      act.ahead = 0.08 * (1 - smooth((elapsed - 160) / 420))
      act.blade!.swing = 1 - smooth((elapsed - 260) / 420)
      break
    case 'foeHit':
      if (phase.face > 0) {
        const jolt = Math.exp(-elapsed / 190)
        act.ahead = -0.08 * jolt
        act.side = Math.sin(elapsed * 0.06) * 0.014 * Math.max(0, 1 - elapsed / 520)
        act.pose = hurtPose(elapsed, forceOf(phase.face), phase.face % 2 ? 1 : -1)
        act.hurt = elapsed < 140
      } else {
        Object.assign(act, dodgeMove(player.hero, 'duck', -1, clamp01(elapsed / 700)))
        act.side -= 0.07 * arc(elapsed / 700)
      }
      break
    case 'spellCast':
    case 'ritualCast':
    case 'glow':
    case 'relight':
      act.stance = 'show'
      act.lift = 0.02 * arc(elapsed / DURATION[phase.name === 'glow' || phase.name === 'relight' ? phase.name : 'spellCast'])
      break
    case 'pickup':
      act.stretch = [1 + 0.1 * arc(elapsed / PICKUP.lifted), 1 - 0.28 * arc(elapsed / PICKUP.lifted)]
      break
    case 'unlock':
      act.stretch = [1.06, 1 - 0.18 * smooth(elapsed / 400)]
      break
    case 'chestOpen':
      act.stance = elapsed > 500 ? 'show' : 'idle'
      act.lift = elapsed > 500 ? 0.03 * Math.abs(Math.sin((elapsed - 500) * 0.009)) : 0
      break
    case 'heal':
      if (phase.rising) act.pose = risePose(risingAt(phase, elapsed)!)
      else act.stretch = [1.06, 1 - 0.2 * arc(elapsed / SIP.done)]
      break
    case 'gust':
      act.turn = -0.12 * arc(elapsed / DURATION.gust)
      break
    case 'scareWarning':
      act.side = Math.sin(elapsed * 0.05) * 0.004
      break
    case 'scareHit':
    case 'curseBite':
      act.side = Math.sin(elapsed * 0.05) * 0.016 * Math.max(0, 1 - elapsed / 900)
      act.lift = 0.02 * arc(elapsed / 300)
      act.hurt = elapsed < 150
      act.pose = hurtPose(elapsed, phase.name === 'scareHit' ? 1 : 0.8, phase.name === 'scareHit' ? -1 : 1)
      break
    case 'rise':
      act.pose = risePose(risingAt(phase, elapsed)!)
      break
    case 'fall':
      act.pose = fallPose(elapsed / DURATION.fall)
      break
    case 'batFlight':
      // Unosi się i drży coraz mocniej, aż znika w dymie.
      act.lift = 0.09 * smooth((elapsed - MORPH.out) / (MORPH.gone - MORPH.out))
      act.side = Math.sin(elapsed * 0.06) * 0.012 * smooth((elapsed - MORPH.out) / 600)
      act.solid = elapsed < MORPH.gone ? 1 : 0
      break
    case 'batLand':
      act.solid = elapsed < BACK ? 0 : 1
      break
    case 'portalIn':
      act.solid = 1 - smooth((elapsed - 420) / 480)
      act.stretch = [1 - 0.6 * smooth((elapsed - 420) / 480), 1 + 0.15 * smooth((elapsed - 420) / 480)]
      break
    case 'portalOut':
      act.solid = smooth(elapsed / 600)
      break
  }
  return act
}

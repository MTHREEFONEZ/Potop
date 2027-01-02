import { DURATION } from '../game/config.ts'
import { bodyOf, currentPlayer, isGhost, wieldedBy, type Wielded } from '../game/reducer.ts'
import type { BodyKind, GameState, PlayerIndex } from '../game/types.ts'
import { BURY, DISMOUNT, GALLOP, HORN, IGNITE, PICKS, bodyAt, CAST, forceOf, GLIDE, isDuel, MAUL, MORPH, PICKUP, isHungover, PERCH, risingAt, SIP, smooth, staggerAt, STRIDE, TURNING } from './camera.ts'
import { SHOT } from './combat.ts'
import { nailMove } from './exorcism.ts'
import type { Figure, Stance } from './figures.ts'
import { finaleOf, slaughter } from './finisher.ts'
import { MONSTERS } from './monsters.ts'
import type { Steed } from './wernyhora.ts'
import { dodgeMove, dodgeOf, fallPose, hurtPose, risePose, UPRIGHT, type BodyPose } from './poses.ts'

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
  /** Co robi zeberopodobny pod jeźdźcem i jak wysoko jest róg (0–1). */
  mount: Steed | null
  horn: number
  /** Broń w ręce i przebieg cięcia: 0 – czeka, 1 – po ciosie. Czarna dama ma same pazury. */
  blade: { kind: Wielded; swing: number } | null
  hurt: boolean
  /** 0–1: ile ciała widać. */
  solid: number
  /** Człowiek czy bestia; `wild` 0–1 mówi, jak bardzo druga postać już się przebija. */
  body: BodyKind
  wild: number
  /** Gwóźdź wbijany w dłoń. */
  rite: Figure['rite']
  /** Papug: celowanie, odrzut, machanie skrzydłami i wzrost (w locie jest zwykłą, małą papużką). */
  aim: number
  kick: number
  flap: number
  size: number
}

/** Tak daleko od siebie, w płytkach, stoją gracz i potwór w walce. */
const FIGHT_GAP = 0.54
/** W locie Papug jest o tyle mniejszy. */
export const TINY = 0.36
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
/** Kiedy po lądowaniu ciało wraca z kłębu dymu. */
const BACK = 560

/** Kto nie ma tury, też wstaje na początku gry i obrywa czarem śmierci; null – po prostu stoi albo leży. */
export function bystanderPose({ phase, players }: GameState, index: PlayerIndex, elapsed: number): BodyPose | null {
  // Budzi się chwilę po tym, kto gra.
  if (phase.name === 'wake') return risePose(risingAt(phase, elapsed - 250)!)
  if (phase.name === 'bury' && phase.victims.includes(index)) return elapsed < BURY.kicks + 150 ? null : hurtPose(Math.min(500, elapsed - BURY.kicks - 150), 1, index % 2 ? 1 : -1)
  if (phase.name === 'crushed' && phase.victims.includes(index)) return players[index].downed ? fallPose(elapsed / DURATION.fall) : hurtPose(elapsed + 200, 0.8, 1)
  if (phase.name === 'maul' && phase.victim === index) return fallPose((elapsed - MAUL.falls) / DURATION.fall)
  // Klątwa kładzie się na ofierze; opętana zwiesza głowę i kiwa się, zanim ktoś inny nią ruszy.
  if (phase.name === 'hexStrike' && phase.victim === index) return phase.hex === 'possess' ? { ...UPRIGHT, pitch: 0.2 * smooth((elapsed - 300) / 500), head: 0.6 * smooth((elapsed - 300) / 500), roll: Math.sin(elapsed * 0.01) * 0.16 * smooth((elapsed - 300) / 500) } : elapsed < 300 ? null : hurtPose(elapsed - 300, 0.8, 1)
  if (phase.name !== 'curseStrike' || phase.victim !== index) return null
  return players[index].downed ? fallPose((elapsed - 300) / DURATION.fall) : elapsed < 300 ? null : hurtPose(elapsed - 300, 1, 1)
}

export function actOf(state: GameState, elapsed: number, steps: number): Act {
  const player = currentPlayer(state)
  const { phase } = state
  const act: Act = { ahead: 0, side: 0, lift: 0, turn: 0, stretch: [1, 1], stance: player.downed ? 'lying' : 'idle', pose: null, twist: 0, stride: 0, blade: null, hurt: false, solid: 1, body: bodyAt(state, elapsed), wild: 0, rite: null, aim: 0, kick: 0, flap: 0, size: 1, mount: player.riding ? { stride: 0 } : null, horn: 0 }
  if (isDuel(phase)) act.blade = { kind: wieldedBy(player), swing: 0 }
  const finale = phase.name === 'foeDead' ? null : finaleOf(phase, elapsed)
  if (finale) {
    const { crown, unit } = MONSTERS[finale.kind]
    slaughter(act, finale, FIGHT_GAP, crown * unit, wieldedBy(player))
    return act
  }
  switch (phase.name) {
    case 'explore':
    case 'walk':
    case 'retreat':
      if (isGhost(player)) break
      if (player.riding) {
        act.mount = { stride: Math.sin((steps / GALLOP) * Math.PI * 2) * 0.95 }
        act.lift = Math.abs(act.mount.stride) * 0.012
        break
      }
      act.stride = Math.sin((steps / STRIDE) * Math.PI * 2)
      act.lift = Math.abs(act.stride) * 0.008
      act.turn = act.stride * 0.05
      if (act.body === 'lowca') {
        // Kuleje: na sztywną nogę opada całym ciężarem i podpiera się laską.
        const lame = Math.max(0, act.stride)
        act.lift = Math.max(0, -act.stride) * 0.007
        act.turn = act.stride * 0.05 - lame * 0.09
        act.pose = { ...UPRIGHT, pitch: 0.1 + lame * 0.07, roll: lame * -0.1, head: 0.08 }
      }
      if (isHungover(player)) {
        // Kac: zwieszona głowa, a ciało przechyla się i znosi raz w lewo, raz w prawo.
        const tipsy = staggerAt(steps)
        act.turn += tipsy * 0.2
        act.side = tipsy * 0.05
        act.pose = { ...UPRIGHT, pitch: 0.18, head: 0.55 + 0.2 * tipsy, crouch: 0.12 * Math.abs(tipsy) }
      }
      break
    case 'pounce': {
      // Galop: na każdą płytkę jeden długi skok.
      const t = clamp01(elapsed / DURATION.pounceStep)
      act.stride = Math.sin(t * Math.PI * 2) * 1.5
      act.lift = 0.045 * Math.sin(t * Math.PI)
      act.pose = { ...UPRIGHT, pitch: 0.25 - 0.5 * t }
      break
    }
    case 'horn': {
      act.horn = smooth((elapsed - 350) / (HORN.lips - 350)) * (1 - smooth((elapsed - HORN.hush) / 450))
      const blow = act.horn * smooth((elapsed - HORN.blows) / 300)
      act.pose = { ...UPRIGHT, pitch: -0.22 * blow, head: -0.2 * blow }
      if (elapsed > HORN.stops) {
        // Wskakuje na grzbiet.
        const t = clamp01((elapsed - HORN.stops) / (HORN.mounts + 200 - HORN.stops))
        act.lift = arc(t) * 0.13
        if (elapsed > HORN.mounts) act.mount = { stride: 0, rear: arc((elapsed - HORN.mounts) / 700) * 0.8, cry: arc((elapsed - HORN.mounts) / 800), flap: arc((elapsed - HORN.mounts) / 750) }
      }
      break
    }
    case 'dismount': {
      act.mount = null
      act.lift = (1 - smooth(elapsed / DISMOUNT.lands)) * 0.07 + 0.06 * arc(elapsed / DISMOUNT.lands)
      act.pose = { ...UPRIGHT, crouch: 0.6 * arc((elapsed - DISMOUNT.lands + 120) / 420) }
      break
    }
    case 'bury': {
      const rear = smooth((elapsed - BURY.rears) / 350) * (1 - smooth((elapsed - BURY.kicks) / 260))
      act.mount = { stride: 0, rear, cry: rear, flap: rear }
      break
    }
    case 'dig': {
      const next = PICKS.findIndex((at) => elapsed < at + 220)
      const since = next < 0 ? 999 : elapsed - PICKS[next]
      act.blade = { kind: 'pick', swing: since > 0 ? 1 - smooth((since - 90) / 130) : smooth((since + 170) / 170) }
      act.pose = { ...UPRIGHT, pitch: 0.12 + 0.4 * act.blade.swing, crouch: 0.15 + 0.2 * act.blade.swing }
      break
    }
    case 'ignite': {
      // Wyciąga spawarkę przed siebie i zionie z niej ogniem.
      const aims = smooth((elapsed - IGNITE.aims) / 380) * (1 - smooth((elapsed - IGNITE.out) / 350))
      act.blade = { kind: 'torch', swing: aims }
      act.pose = { ...UPRIGHT, pitch: 0.2 * aims, head: -0.1 * aims, crouch: 0.12 * aims }
      act.ahead = 0.05 * aims
      break
    }
    case 'weld': {
      const bent = smooth(elapsed / 400) * (1 - smooth((elapsed - 2300) / 400))
      act.pose = { ...UPRIGHT, pitch: 0.42 * bent, head: 0.24 * bent, crouch: 0.18 * bent }
      break
    }
    case 'nail': {
      const { raised, drive, wound, since, rewind } = nailMove(phase, elapsed)
      const jolt = since >= 0 ? Math.exp(-since / 200) : 0
      act.blade = null
      if (raised > 0.35) act.rite = { hand: phase.hand === 'right' ? 1 : -1, drive: Math.max(0, drive - wound * 0.15), through: phase.through }
      act.pose = { ...UPRIGHT, pitch: 0.16 * raised + jolt * 0.3, crouch: jolt * 0.35 + 0.1 * raised, head: 0.3 * raised - jolt * 0.9 }
      act.side = Math.sin(elapsed * 0.06) * 0.008 * jolt
      // Gdy czas się cofa, postać unosi się o włos nad ziemię.
      if (rewind > 0) act.lift = 0.035 * Math.sin(rewind * Math.PI)
      break
    }
    case 'morph': {
      const { swap, home } = TURNING[phase.into]
      act.blade = null
      if (phase.into === 'beast' && elapsed < swap) {
        // Zgina się wpół, prostuje z rykiem i drży, a sierść rozrywa płaszcz.
        const t = clamp01(elapsed / swap)
        act.wild = smooth((t - 0.2) / 0.75)
        act.pose = { ...UPRIGHT, pitch: 0.75 * arc(t / 0.62), crouch: 0.6 * arc(t / 0.62), arms: 0.8 * smooth((t - 0.6) / 0.3), head: 0.5 * arc(t / 0.55) - 0.4 * smooth((t - 0.6) / 0.3) }
        act.stretch = [1 + 0.22 * act.wild, 1 + 0.06 * act.wild]
        act.side = Math.sin(elapsed * 0.07) * 0.012 * act.wild
      } else if (phase.into === 'beast') {
        // Bestia wyrasta z kłębu krwi i wyje.
        const t = clamp01((elapsed - swap) / (home - swap))
        act.wild = smooth(t / 0.3) * (1 - smooth((t - 0.6) / 0.4))
        act.stretch = [0.7 + 0.3 * smooth(t / 0.18), 0.6 + 0.4 * smooth(t / 0.22)]
      } else if (elapsed < swap) {
        const t = clamp01(elapsed / swap)
        act.pose = { ...UPRIGHT, crouch: smooth(t) * 0.8, head: 0.8 * smooth(t) }
        act.stretch = [1 - 0.25 * smooth((t - 0.4) / 0.6), 1 - 0.3 * smooth((t - 0.4) / 0.6)]
        act.side = Math.sin(elapsed * 0.08) * 0.014 * smooth(t)
      } else {
        // Człowiek klęczy, ciężko dyszy i powoli wstaje.
        const t = clamp01((elapsed - swap) / (home - swap))
        act.wild = 0.5 * (1 - smooth(t / 0.5))
        act.pose = { ...UPRIGHT, crouch: 1 - smooth((t - 0.35) / 0.6), kneel: 1 - smooth((t - 0.3) / 0.5), pitch: 0.7 * (1 - smooth((t - 0.4) / 0.6)), brace: 0.9 * (1 - smooth((t - 0.3) / 0.4)), head: 0.4 * (1 - smooth((t - 0.5) / 0.5)) }
      }
      break
    }
    case 'maul': {
      const strike = MAUL.hits.findIndex((at) => elapsed < at + 160)
      const at = strike < 0 ? Infinity : MAUL.hits[strike]
      act.blade = { kind: 'claws', swing: strike < 0 ? 0.6 : smooth((elapsed - at + 200) / 220) }
      act.ahead = 0.07 * smooth(elapsed / 420)
      act.lift = 0.05 * arc(elapsed / 480)
      // Szarpie łbem to w jedną, to w drugą stronę.
      act.pose = { ...UPRIGHT, pitch: 0.7 * smooth((elapsed - 500) / 500), head: smooth((elapsed - 500) / 500), roll: Math.sin(elapsed * 0.021) * 0.35 * smooth((elapsed - 600) / 300) * (1 - smooth((elapsed - 2300) / 500)) }
      break
    }
    case 'loot':
      act.pose = { ...UPRIGHT, pitch: 0.6, head: 0.7 }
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
        const { kind, way } = dodgeOf(bodyOf(player), phase.attack)
        Object.assign(act, dodgeMove(bodyOf(player), kind, way, clamp01(elapsed / DURATION.dodgeResult)))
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
        Object.assign(act, dodgeMove(bodyOf(player), 'duck', -1, clamp01(elapsed / 700)))
        act.side -= 0.07 * arc(elapsed / 700)
      }
      break
    case 'aim':
      act.aim = smooth(elapsed / (DURATION.aim * 0.6))
      break
    case 'shot': {
      const since = elapsed - SHOT.fires
      act.aim = 1 - smooth((since - 500) / 350)
      act.kick = since < 0 ? 0 : Math.exp(-since / 140)
      act.ahead = -0.03 * act.kick
      break
    }
    case 'scout':
      act.flap = smooth(elapsed / 220) * (1 - smooth((elapsed - DURATION.scout + 320) / 300))
      act.lift = Math.abs(Math.sin(elapsed * 0.012)) * 0.03 * act.flap
      break
    case 'glide': {
      const t = smooth((elapsed - GLIDE.out) / (GLIDE.small - GLIDE.out))
      act.flap = smooth(elapsed / 200)
      act.size = mix(1, TINY, t)
      act.lift = 0.3 * smooth(elapsed / DURATION.glideStart)
      act.pose = { ...UPRIGHT, pitch: 0.75 * t, head: -0.6 * t }
      break
    }
    case 'perch': {
      // Siedzi na ramieniu, a potem zeskakuje i w powietrzu rośnie do zwykłych rozmiarów.
      const t = smooth((elapsed - PERCH.hops) / (PERCH.lands - PERCH.hops))
      act.size = mix(TINY, 1, t)
      act.flap = Math.max(1 - smooth(elapsed / 260), arc((elapsed - PERCH.hops + 80) / (PERCH.lands - PERCH.hops + 160)))
      break
    }
    case 'trip': {
      // Krasnal depcze własną brodę i leci na twarz, prosto pod nogi potwora.
      const low = smooth(elapsed / 380) * (1 - smooth((elapsed - 820) / 600))
      act.blade = null
      act.ahead = 0.1 * low
      act.pose = { ...UPRIGHT, pitch: 1.25 * low, head: -0.5 * low, crouch: 0.35 * low, roll: Math.sin(elapsed * 0.02) * 0.14 * low }
      break
    }
    case 'spellCast':
    case 'ritualCast':
    case 'hexCast':
    case 'glow':
    case 'relight':
      act.stance = 'show'
      if (phase.name === 'glow' && phase.fighting) {
        // Oślepia potwora: skok z dłonią wyciągniętą prosto w jego oczy.
        act.blade = null
        act.ahead = 0.06 * arc((elapsed - CAST.burst + 200) / 700)
      }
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

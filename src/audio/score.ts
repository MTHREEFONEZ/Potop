import { DURATION } from '../game/config.ts'
import { currentPlayer, isGhost, isScare } from '../game/reducer.ts'
import type { Attacker, GameState, ItemKind, MonsterKind, NoticeCode } from '../game/types.ts'
import { BOSS, CAST, GUST, HOARD_RISES, MAUL, MORPH, PICKUP, RELIGHT, SIP, TURNING, UNLOCK_REACH } from '../render/camera.ts'
import { hitsOf } from '../render/exorcism.ts'
import { PLUNGE } from '../render/castle.ts'
import { RITE } from '../render/rite.ts'
import type { SoundName } from './sounds.ts'

// Partytura: który dźwięk pada w której chwili etapu. Czasy pochodzą z animacji, więc obraz i dźwięk trzymają się razem.

/** Dźwięk i opóźnienie w ms od tej chwili. */
export type Cue = readonly [sound: SoundName, after: number]

const VOICES: Record<MonsterKind, SoundName> = { rat: 'rat', keeper: 'bones', swordsman: 'bones', axeman: 'bones', bies: 'imp', licho: 'licho', wapierz: 'vampire', zeber: 'caw' }
const voiceOf = (who: Attacker): SoundName => (isScare(who) ? 'dread' : VOICES[who])

/** Odmowy: gracz chciał czegoś, czego teraz zrobić nie może. */
const REFUSALS: ReadonlySet<NoticeCode> = new Set<NoticeCode>([
  'rubble', 'mapEnd', 'noMoves', 'inventoryFull', 'needKey', 'keyNeedsChest', 'spellNeedsFoe', 'noVictim', 'alreadyHealing', 'noGrip', 'portalAsleep',
  'glowSpent', 'crawlSpent', 'crawlBlocked', 'crawlUnder', 'crawlStay', 'notHungry', 'hungover', 'noPrey', 'spared',
])

const grabbed = (item: ItemKind): SoundName => (item === 'key' ? 'keys' : item === 'pain' || item === 'death' || item === 'healing' ? 'parchment' : 'metal')
const every = (count: number, gap: number, sound: SoundName, from = 0): Cue[] => Array.from({ length: count }, (_, i) => [sound, from + i * gap] as const)

/** Dźwięki całego etapu, który właśnie się zaczął. */
export function phaseCues(state: GameState): readonly Cue[] {
  const { phase } = state
  const player = currentPlayer(state)
  const foe = state.tiles[`${player.cell.x},${player.cell.y}`]?.monster?.kind
  switch (phase.name) {
    case 'plunge':
      return [['quake', 0], ['collapse', PLUNGE.drops], ['plunge', PLUNGE.drops + 200]]
    case 'sack':
      return phase.chosen.length === 0 ? [['sack', RITE.thuds], ['ghost', RITE.ghost], ['whoosh', RITE.enters], ['light', RITE.emerge]] : [['sack', RITE.lands]]
    case 'possess':
      return [['ghost', 0], ['whoosh', RITE.merges], ['sack', RITE.sinks + 300]]
    case 'rouse':
      return [['cloth', RITE.parts], ['rip', RITE.bursts], ['light', RITE.bursts + 100]]
    case 'wake':
      return [['cloth', DURATION.wake - DURATION.rise + 300], ['step', DURATION.wake - 900], ['step', DURATION.wake - 450]]
    case 'turnIntro':
      return phase.awake ? [] : [['turn', 0]]
    case 'choose':
      return [['stone', 0]]
    case 'walk':
      if (phase.breach) return [['ghostWall', 0], ...(phase.placed ? ([['reveal', 350]] as const) : [])]
      return phase.placed ? [['reveal', 150]] : []
    case 'event':
      if (phase.event === 'chest') return [['light', 100]]
      if (phase.boss) return [['dread', 0], ['caw', BOSS.lurks], ['feathers', BOSS.shuts], ...every(3, 420, 'beat', BOSS.shuts + 300), ['scream', BOSS.leaps], ['caw', BOSS.leaps + 60], ['strike', BOSS.leaps + 120]]
      return foe ? [[VOICES[foe], 200]] : []
    case 'dodge':
      return [['swing', Math.max(0, phase.ms - 260)]]
    case 'dodgeResult':
      return phase.outcome === 'dodged' ? [['dodge', 0]] : [['hurt', 0]]
    case 'playerRolling':
    case 'foeRolling':
      return [['dice', 0]]
    case 'playerStrike':
      return [[player.beast ? 'whoosh' : 'swing', DURATION.playerStrike - 260]]
    case 'playerHit':
      return phase.face === 0 && !phase.extra ? [['miss', 0]] : [[player.beast ? 'claw' : 'slash', 0]]
    case 'foeStrike':
      return foe ? [[VOICES[foe], 0]] : []
    case 'foeHit':
      return phase.face > 0 ? [['hurt', 0]] : [['miss', 0]]
    case 'foeDead':
      return phase.kind === 'zeber' ? [['caw', 0], ['slain', 120], ['feathers', 500], ['light', HOARD_RISES]] : [[VOICES[phase.kind], 0], ['slain', 120]]
    case 'trophy':
      return [['fanfare', 0], ['keys', 250]]
    case 'finale':
      return [['fanfare', 2300]]
    case 'spellCast':
    case 'ritualCast':
      return [['burn', 0], phase.spell === 'healing' ? ['heal', 550] : [phase.spell === 'death' ? 'castDeath' : 'castPain', DURATION.spellCast - 760]]
    case 'spellHit':
      return phase.spell === 'healing' ? [['heal', 0]] : foe ? [['strike', 0], [VOICES[foe], 260]] : [['strike', 0]]
    case 'curseStrike':
      return [['strike', 0], ['curse', 200]]
    case 'curseBite':
      return [['curse', 0], ['hurt', 250]]
    case 'nail': {
      const { hits, back } = hitsOf(phase)
      return [...hits.map((at) => ['nail', at] as const), ['rewind', back]]
    }
    case 'morph': {
      const { out, swap } = TURNING[phase.into]
      return phase.into === 'beast' ? [['bonesCrack', out], ['roar', swap]] : [['vanish', out], ['cloth', swap]]
    }
    case 'hunt':
      return [['imp', 0]]
    case 'pounce':
      return [['paw', 40], ['paw', 130], ['paw', 280], ['paw', 350]]
    case 'maul':
      return [['roar', 0], ...MAUL.hits.map((at) => ['claw', at] as const), ['body', MAUL.falls + 350]]
    case 'batFlight':
      return [['smoke', MORPH.burst], ['rat', MORPH.gone], ...every(Math.floor((DURATION.batMorph - MORPH.spread) / 420) + Math.min(24, Math.ceil(((phase.path.length - 1) * DURATION.batStep) / 420)), 420, 'flap', MORPH.spread)]
    case 'batLand':
      return [['flap', 0], ['smoke', 200], ['heal', 500]]
    case 'retreat':
      return every(3, DURATION.retreatStep / 3, 'step')
    case 'fall':
      return [['hurt', 0], ['body', 700]]
    case 'rest':
      return [['cloth', 0]]
    case 'rise':
      return [['cloth', 250], ['step', DURATION.rise - 900], ['step', DURATION.rise - 450]]
    case 'crawl':
      return every(3, DURATION.crawl / 3, 'crawl')
    case 'pickup':
      return [['cloth', 150], [grabbed(phase.item), PICKUP.grab], ...(phase.dropped ? ([['metal', PICKUP.grab + 260]] as const) : []), ['stow', PICKUP.pocket]]
    case 'unlock':
      return [['keys', 150], ['lock', UNLOCK_REACH]]
    case 'chestOpen':
      return [['chest', 0]]
    case 'scareWarning':
      return [['dread', 0], ...every(Math.floor(phase.ms / 560) + 1, 560, 'beat')]
    case 'scareLeap':
      return [['scream', DURATION.scareLeap * 0.42]]
    case 'scareHit':
      return [['scream', 0], ['hurt', 120]]
    case 'scareGone':
      return [['vanish', 0]]
    case 'gust':
      return [['wind', 0], ['snuff', GUST.dies]]
    case 'glow':
      return [['light', CAST.raised]]
    case 'relight':
      return [['flame', RELIGHT.lit - 60]]
    case 'heal':
      return [['water', SIP.dip], ['heal', SIP.mouth]]
    case 'portalIn':
      return [['portal', 0]]
    case 'portalOut':
      return [['portalOut', 0]]
    case 'prowl': {
      const steps = Math.max(...phase.moves.map(({ path }) => path.length - 1))
      return [['dread', 0], ...every(steps * 2, DURATION.prowlStep / 2, 'paw', DURATION.prowlIntro), ...phase.moves.slice(0, 1).map(({ monster }) => [voiceOf(monster.kind), 250] as const)]
    }
    default:
      return []
  }
}

/** Dźwięki zmian wewnątrz etapu: obrót płytki, wybór z listy, klawisz uniku, odmowa. */
export function changeCues(before: GameState, now: GameState): readonly Cue[] {
  const cues: Cue[] = []
  const [old, next] = [before.phase, now.phase]
  if (now.notice && now.notice.id !== before.notice?.id && REFUSALS.has(now.notice.code)) cues.push(['refuse', 0])
  if (now.world !== before.world) cues.push(['tick', 0])
  if (old.name === 'choose' && next.name === 'walk') cues.push(['slab', 0])
  if (old.name === 'heroes' && next.name === 'heroes' && old.choice !== next.choice) cues.push(['whoosh', 0])
  if (old.name === 'choose' && next.name === 'choose' && (old.turn !== next.turn || old.card !== next.card)) cues.push(['stone', 0])
  if ((old.name === 'portal' || old.name === 'hunt') && old.name === next.name && old.choice !== next.choice) cues.push(['tick', 0])
  if (old.name === 'dodge' && next.name === 'dodge' && next.held.length > old.held.length) cues.push(['key', 0])
  if ((next.name === 'stunned' || next.name === 'ritual') && next.spell) {
    const known = old.name === next.name ? old : null
    if (known?.spell !== next.spell) cues.push(['parchment', 0])
    // Znak się nie udał.
    else if (next.score !== null && next !== old) cues.push(['refuse', 0])
  }
  return cues
}

/** Czy ta postać stawia słyszalne kroki i jakie. */
export const footOf = (state: GameState): SoundName | null => {
  const player = currentPlayer(state)
  return isGhost(player) ? null : player.beast ? 'paw' : 'step'
}

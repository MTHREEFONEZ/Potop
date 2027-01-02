import { DURATION, PARADE, paradeTimes } from '../game/config.ts'
import { bodyOf, currentPlayer, glideTime, isGhost, isScare } from '../game/reducer.ts'
import type { Attacker, GameState, ItemKind, MonsterKind, NoticeCode } from '../game/types.ts'
import { BOSS, BURY, CAST, DISMOUNT, HORN, IGNITE, PICKS, WELD, GUST, HOARD_RISES, MAUL, MORPH, PERCH, PICKUP, RELIGHT, SIP, TURNING, UNLOCK_REACH } from '../render/camera.ts'
import { SHOT } from '../render/combat.ts'
import { DEBUT, isBossDebut } from '../render/entrance.ts'
import { hitsOf } from '../render/exorcism.ts'
import { BURST, fatalityOf, HIT, isBloody, type Ending } from '../render/finisher.ts'
import { denOf, type Mischief } from '../render/haunting.ts'
import { GRAVE, HOLE, JOKE } from '../render/parade.ts'
import { PLUNGE } from '../render/castle.ts'
import { RITE } from '../render/rite.ts'
import type { SoundName } from './sounds.ts'

// Partytura: który dźwięk pada w której chwili etapu. Czasy pochodzą z animacji, więc obraz i dźwięk trzymają się razem.

/** Dźwięk i opóźnienie w ms od tej chwili. */
export type Cue = readonly [sound: SoundName, after: number]

const VOICES: Record<MonsterKind, SoundName> = { rat: 'rat', keeper: 'bones', swordsman: 'bones', axeman: 'bones', bies: 'imp', licho: 'licho', wapierz: 'vampire', utopiec: 'drowned', zeber: 'caw' }
const voiceOf = (who: Attacker): SoundName => (isScare(who) ? 'dread' : VOICES[who])

/** Odmowy: gracz chciał czegoś, czego teraz zrobić nie może. */
const REFUSALS: ReadonlySet<NoticeCode> = new Set<NoticeCode>([
  'rubble', 'mapEnd', 'noMoves', 'inventoryFull', 'needKey', 'keyNeedsChest', 'spellNeedsFoe', 'noVictim', 'alreadyHealing', 'noGrip', 'portalAsleep',
  'nothingToDrop', 'scoutSpent', 'scoutWhere', 'flyTired', 'flyAlone', 'crawlSpent', 'crawlBlocked', 'crawlUnder', 'crawlStay', 'notHungry', 'hungover', 'noPrey', 'spared',
  'lockedOut', 'silenced', 'hexNeedsScroll', 'echoEmpty', 'echoNeedsFoe', 'noHexVictim', 'lockLost',
  'hornSpent', 'hornTired', 'rideDark', 'digTired', 'buryWhere', 'buryHoly', 'buryFoe', 'burySpent',
])

const grabbed = (item: ItemKind): SoundName => (item === 'key' ? 'keys' : item === 'pain' || item === 'death' || item === 'healing' ? 'parchment' : 'metal')
const every = (count: number, gap: number, sound: SoundName, from = 0): Cue[] => Array.from({ length: count }, (_, i) => [sound, from + i * gap] as const)

/** Co słychać, gdy Zeber wariuje tuż obok. */
export const PRANK_SOUNDS: Record<Mischief, SoundName | null> = { still: null, claw: 'scratch', scream: 'shriek', stalk: 'twitch', slam: 'strike', drink: 'gurgle' }
/** Między ciosami Zeber drapie mury, wrzeszczy i dygocze. */
function pranksOf(state: GameState, foe: MonsterKind | undefined): Cue[] {
  const sound = foe === 'zeber' ? PRANK_SOUNDS[denOf(state, true, 0, 0).mischief] : null
  return sound ? [[sound, 450]] : []
}

/** Pierwsze wejście każdego z potworów; chwile muszą się zgadzać z `debutOf`. */
function debutCues(foe: MonsterKind): Cue[] {
  const roar: Cue[] = [[VOICES[foe], 2240], ['doom', 2240]]
  switch (foe) {
    case 'rat':
      return [...every(7, 80, 'paw', 420), ['scratch', 960], ['rat', 1400], ['strike', 1640], ...roar]
    case 'keeper':
      return [['dread', 0], ...every(5, 210, 'bones', 750), ['bonesCrack', 1850], ['keys', 2000], ...roar]
    case 'swordsman':
      return [['dread', 0], ...every(3, 350, 'step', 900), ['metal', 1880], ['swing', 2220], ['slash', 2400], ...roar]
    case 'axeman':
      return [['dread', 0], ['whoosh', 560], ['caveIn', 880], ['strike', 880], ['metal', 1700], ...roar]
    case 'bies':
      return [['imp', 250], ['imp', 800], ['whoosh', 1250], ['burn', 1600], ['strike', 1640], ['paw', 2040], ...roar]
    case 'licho':
      return [['whisper', 180], ['whisper', 740], ['scream', 1380], ['vanish', 1850], ...roar]
    case 'wapierz':
      return [['smoke', 120], ...every(5, 300, 'flap', 350), ['feathers', 1500], ['whoosh', 2120], ...roar]
    case 'utopiec':
      return [['water', 150], ['drip', 500], ['water', 760], ['splash', 1170], ...every(2, 260, 'beat', 1300), ['splash', 1690], ['drowned', 1720], ['strike', 1740], ...roar]
    default:
      return roar
  }
}

/** Jak brzmi każde z zakończeń; rozpad leci w zwolnionym tempie, więc ma długi pogłos. */
const ENDS: Record<Ending, readonly Cue[]> = {
  burst: [['bonesCrack', 0], ['burst', BURST], ['doom', BURST]],
  split: [['whoosh', BURST - 200], ['slash', BURST], ['tear', BURST + 60], ['doom', BURST], ['body', BURST + 1500]],
  sever: [['whoosh', BURST - 200], ['slash', BURST], ['tear', BURST + 40], ['doom', BURST], ['body', BURST + 1350]],
  nail: [['whoosh', BURST - 220], ['caveIn', BURST], ['crunch', BURST], ['doom', BURST]],
  spike: [['whoosh', BURST - 220], ['crunch', BURST], ['tear', BURST + 30], ['doom', BURST]],
  flat: [['whoosh', 0], ['strike', BURST], ['burst', BURST], ['doom', BURST]],
  shred: [['bonesCrack', 0], ['rip', BURST], ['tear', BURST], ['tear', BURST + 260], ['doom', BURST]],
  behead: [['whoosh', BURST - 200], ['slash', BURST], ['tear', BURST + 40], ['doom', BURST], ['body', BURST + 1700]],
  ash: [['burn', 0], ['burn', BURST + 200], ['flame', BURST], ['doom', BURST]],
}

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
    case 'parade': {
      const times = paradeTimes(phase)
      const faces = Array.from({ length: phase.heroes }, (_, i): Cue[] => [['step', PARADE.look + i * times.face + 60], ['whoosh', PARADE.look + i * times.face + 200], ['beat', PARADE.look + (i + 0.45) * times.face], ['step', PARADE.look + (i + 0.93) * times.face]])
      return [
        ['wind', 100],
        ['farShriek', HOLE.shadow],
        ['flap', HOLE.shadow + 80],
        ...Array.from({ length: phase.heroes }, (_, i): Cue => ['flame', HOLE.lights + (i * 850) / phase.heroes]),
        ...faces.flat(),
        ['dread', times.grave],
        ['whisper', times.grave + GRAVE.reads + 300],
        ...every(6, 190, 'splat', times.grave + GRAVE.smears),
        ['farShriek', times.grave + GRAVE.smeared],
        ...(phase.joke ? JOKE.flatMap(([at]): Cue[] => [['bark', times.jokes + at], ['bark', times.jokes + at + 420]]) : []),
        ['quake', times.falls],
        ['collapse', times.falls + 420],
        ['plunge', times.falls + 700],
      ]
    }
    case 'weld':
      return [['metal', 0], ...every(4, 420, 'weld', WELD.sparks), ['doom', WELD.done], ['strike', WELD.done]]
    case 'ignite':
      return [['bark', 0], ['weld', IGNITE.fires], ['burn', IGNITE.fires + 250], ['flame', IGNITE.fires + 300], ...(foe ? ([[VOICES[foe], IGNITE.fires + 420]] as const) : [])]
    case 'burn':
      return [['flame', 0], ['burn', 120], ...(foe ? ([[VOICES[foe], 250]] as const) : [])]
    case 'wake':
      return [['cloth', DURATION.wake - DURATION.rise + 300], ['step', DURATION.wake - 900], ['step', DURATION.wake - 450]]
    case 'turnIntro':
      return phase.awake ? [] : [['turn', 0], ...(phase.drank ? ([['gurgle', 350]] as const) : [])]
    case 'choose':
      return [['stone', 0]]
    case 'walk':
      if (phase.breach) return [['ghostWall', 0], ...(phase.placed ? ([['reveal', 350]] as const) : [])]
      if (phase.smash) return [['crunch', 0], ['caveIn', 60]]
      return phase.placed ? [['reveal', 150]] : []
    case 'event':
      if (phase.event === 'chest') return [['light', 100]]
      if (isBossDebut(phase)) {
        const walls = [DEBUT.right, DEBUT.left].flatMap((at): Cue[] => [['whoosh', at - 120], ['crunch', at + 130], ['scratch', at + 220], ['caw', at + 420]])
        return [['dread', 0], ['whisper', DEBUT.hangs], ['feathers', DEBUT.leans], ...every(3, 420, 'beat', DEBUT.leans + 100), ['doom', DEBUT.shrieks - 20], ['shriek', DEBUT.shrieks], ['scream', DEBUT.shrieks + 10], ['shriek', DEBUT.shrieks + 480], ['whoosh', DEBUT.gone - 120], ...walls, ['feathers', DEBUT.roof], ['twitch', DEBUT.roof + 150], ['slab', DEBUT.lands - 240], ['strike', DEBUT.lands], ['burst', DEBUT.lands + 120], ...every(5, 260, 'splat', DEBUT.lands + 300), ['gurgle', DEBUT.lands + 500], ['shriek', DEBUT.rears + 250], ['doom', DEBUT.rears + 250]]
      }
      if (foe && phase.meeting === 'first') return debutCues(foe)
      if (phase.boss) return [['dread', 0], ['caw', BOSS.lurks], ['feathers', BOSS.shuts], ['twitch', BOSS.shuts + 250], ...every(2, 420, 'beat', BOSS.shuts + 300), ['doom', BOSS.leaps - 20], ['shriek', BOSS.leaps], ['scream', BOSS.leaps + 10], ['strike', BOSS.leaps + 120], ['shriek', BOSS.leaps + 640], ['splat', BOSS.lands + 60], ['caw', BOSS.back]]
      return foe ? [[VOICES[foe], 200]] : []
    case 'dodge':
      return [['swing', Math.max(0, phase.ms - 260)], ...(phase.attack === 0 ? pranksOf(state, foe) : [])]
    case 'playerRoll':
      return pranksOf(state, foe)
    case 'aim':
      return [['metal', 0]]
    case 'shot':
      return [['shot', SHOT.fires], ...(foe ? ([[VOICES[foe], SHOT.fires + 200]] as const) : [])]
    case 'scout':
      return [...every(5, 380, 'flap'), ...every(2, 980, 'chirp', 120)]
    case 'lure': {
      const { monster } = state.tiles[`${phase.target.x},${phase.target.y}`]
      return [['reveal', 0], ...(monster ? ([[VOICES[monster.kind], 650]] as const) : []), ['chirp', 1400]]
    }
    case 'glide':
      return [['chirp', 80], ...every(Math.ceil((DURATION.glideStart + glideTime(phase.path)) / 420), 420, 'flap', 180)]
    case 'horn':
      return [['horn', HORN.blows], ...every(6, 150, 'gallop', HORN.comes), ['finch', HORN.comes + 150], ['cloth', HORN.stops], ['finch', HORN.mounts + 120]]
    case 'dismount':
      return [['cloth', 0], ['step', DISMOUNT.lands], ['finch', 250], ...every(6, 150, 'gallop', DISMOUNT.runs)]
    case 'bury':
      return [['finch', BURY.rears], ['crunch', BURY.kicks], ['caveIn', BURY.kicks + 60]]
    case 'crushed':
      return [['hurt', 0]]
    case 'dig':
      return [...PICKS.map((at) => ['pick', at] as const), ['caveIn', PICKS[2] + 200]]
    case 'perch':
      return [['chirp', 150], ['heal', 450], ['flap', PERCH.hops], ['step', PERCH.lands]]
    case 'finish':
      return phase.step === 0 ? [['doom', 0], ...every(3, 430, 'beat', 250)] : []
    case 'blow': {
      const move = fatalityOf(phase).blows[phase.step]
      if (move === 'trample') return [['whoosh', HIT - 250], ...every(3, 170, 'body', HIT), ...every(3, 170, 'splat', HIT + 20), [VOICES[phase.kind], HIT + 120]]
      if (move === 'swing') return [['whoosh', HIT - 260], ['body', HIT], ['whoosh', HIT + 60], ['crunch', HIT + 290], [VOICES[phase.kind], HIT + 330]]
      return [['whoosh', HIT - 250], [isBloody(move) ? 'tear' : 'crunch', HIT], [VOICES[phase.kind], HIT + 120]]
    }
    case 'gore':
      return [...ENDS[fatalityOf(phase).end], ...every(6, 260, 'splat', BURST + 1000), ['fatality', 2000]]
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
      return foe ? [[VOICES[foe], 0], ...(foe === 'utopiec' ? ([['splash', 120]] as const) : [])] : []
    case 'foeHit':
      return phase.face > 0 ? [['hurt', 0]] : [['miss', 0]]
    case 'foeDead':
      if (phase.torn) return phase.kind === 'zeber' ? [['slain', 0], ['feathers', 300], ['light', HOARD_RISES]] : [['slain', 0]]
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
    case 'trip':
      return [['cloth', 0], ['body', 330], ['metal', 420], ['giggle', 900]]
    case 'incant':
      return phase.hex === 'lock' ? [['water', 0], ['padlock', 250], ['parchment', 350]] : [['parchment', 0]]
    case 'grimoire':
      return [['parchment', 0], ['giggle', 200]]
    case 'hex':
      return [['light', 0]]
    case 'hexCast':
      return [['burn', 0], [phase.hex === 'possess' ? 'ghost' : 'castDeath', DURATION.hexCast - 760]]
    case 'hexStrike':
      return [['strike', 0], ...(phase.hex === 'lock' ? ([['padlock', 200], ['water', 500]] as const) : phase.hex === 'possess' ? ([['whoosh', 100], ['whisper', 300]] as const) : ([['curse', 200], ['giggle', 900]] as const))]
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
      return phase.fighting ? [['light', CAST.raised], ['strike', CAST.burst], ...(foe ? ([[foe === 'zeber' ? 'shriek' : VOICES[foe], CAST.burst + 120]] as const) : [])] : [['light', CAST.raised]]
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
  if (old.name === 'drop' && before.tiles !== now.tiles) cues.push(['stow', 0], ['metal', 180])
  if (now.world !== before.world) cues.push(['tick', 0])
  if (old.name === 'choose' && next.name === 'walk') cues.push(['slab', 0])
  if (old.name === 'heroes' && next.name === 'heroes' && old.choice !== next.choice) cues.push(['whoosh', 0])
  if (old.name === 'choose' && next.name === 'choose' && (old.turn !== next.turn || old.card !== next.card)) cues.push(['stone', 0])
  if (next.name === 'incant' && old.name === 'incant' && next !== old) cues.push(['refuse', 0])
  if ((old.name === 'portal' || old.name === 'hunt' || old.name === 'grimoire' || old.name === 'hex') && old.name === next.name && old.choice !== next.choice) cues.push(['tick', 0])
  if (old.name === 'dodge' && next.name === 'dodge' && next.held.length > old.held.length) cues.push(['key', 0])
  if ((next.name === 'stunned' || next.name === 'ritual') && next.spell) {
    const known = old.name === next.name ? old : null
    if (known?.spell !== next.spell) cues.push(['parchment', 0])
    // Znak się nie udał.
    else if (next.score !== null && next !== old) cues.push(['refuse', 0])
  }
  return cues
}

/** Czy ktoś podpiera się laską. */
export const isLame = (state: GameState): boolean => bodyOf(currentPlayer(state)) === 'lowca'

/** Czy ta postać stawia słyszalne kroki i jakie. */
export const footOf = (state: GameState): SoundName | null => {
  const player = currentPlayer(state)
  return isGhost(player) ? null : player.riding ? 'gallop' : player.beast ? 'paw' : 'step'
}

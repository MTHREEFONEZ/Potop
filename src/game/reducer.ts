import {
  DODGE_KEYS,
  DODGE_TIME_MS,
  DURATION,
  FEAR_MAX,
  FEAR_RELIEF,
  INVENTORY_SLOTS,
  LIT_CHANCE,
  MOVES_PER_TURN,
  PANIC_DAMAGE,
  PLAYER_DIE,
  PLAYER_MAX_HP,
  RAT_ATTACKS_MAX,
  RAT_ATTACKS_MIN,
  RAT_CHANCE,
  RAT_DIE,
  RAT_HP,
  WIND_CHANCE,
} from './config.ts'
import {
  cellKey,
  DIRS,
  distanceToLight,
  drawOffer,
  exitsFor,
  neighbour,
  passageAt,
  pathToSafety,
  sameCell,
  tileAt,
  turnDir,
} from './dungeon.ts'
import { chance, pick, randomInt } from './rng.ts'
import type { Action, Cell, Dir, GameState, NoticeCode, Phase, Player, Tile } from './types.ts'

const START: Cell = { x: 0, y: 0 }

export function createGame(seed: number): GameState {
  const start: Tile = {
    ...START,
    kind: 'chamber',
    exits: [true, true, true, true],
    lit: true,
    windy: false,
    visited: true,
    rat: null,
    chest: null,
    items: [],
  }
  const player = (dir: Dir): Player => ({
    cell: START,
    dir,
    hp: PLAYER_MAX_HP,
    items: [],
    points: 0,
    fear: 0,
    candle: true,
    downed: false,
  })
  return {
    rng: seed | 0,
    tiles: { [cellKey(START)]: start },
    players: [player(0), player(2)],
    current: 0,
    movesLeft: MOVES_PER_TURN,
    phase: { name: 'title' },
    phaseId: 0,
    notice: null,
  }
}

export const currentPlayer = (state: GameState): Player => state.players[state.current]

export const currentTile = (state: GameState): Tile => tileAt(state.tiles, currentPlayer(state).cell)!

/** Zgaszoną świecę da się zapalić tylko w czerwonym kręgu na płytce startowej. */
export const canRelight = (state: GameState): boolean => {
  const { cell, candle } = currentPlayer(state)
  return !candle && sameCell(cell, START)
}

/** Ile trwa etap, który kończy się sam; null = czekamy na gracza. */
export function phaseDuration(phase: Phase): number | null {
  switch (phase.name) {
    case 'turnIntro':
      return DURATION.turnIntro
    case 'walk':
      return phase.placed ? DURATION.walkNewTile : DURATION.walk
    case 'event':
      return phase.event === 'rat' ? DURATION.eventRat : DURATION.eventChest
    case 'dodge':
      return DODGE_TIME_MS
    case 'dodgeResult':
      if (phase.outcome !== 'dodged') return DURATION.dodgeFailed
      return phase.attack === phase.total ? DURATION.dodgeWon : DURATION.dodgeResult
    case 'playerRolling':
    case 'ratRolling':
      return DURATION.diceRoll
    case 'playerStrike':
      return DURATION.playerStrike
    case 'ratStrike':
      return DURATION.ratStrike
    case 'playerHit':
    case 'ratHit':
      return DURATION.diceResult
    case 'ratDead':
      return DURATION.ratDead
    case 'retreat':
      return DURATION.retreatStep
    case 'fall':
      return DURATION.fall
    case 'pickup':
      return DURATION.pickup
    case 'unlock':
      return DURATION.unlock
    case 'chestOpen':
      return DURATION.chestOpen
    case 'panic':
      return DURATION.panic
    case 'gust':
      return DURATION.gust
    case 'relight':
      return DURATION.relight
    default:
      return null
  }
}

/** Czy obecny etap to starcie ze szczurem (HUD pokazuje wtedy panel walki). */
export function isCombat(phase: Phase): boolean {
  switch (phase.name) {
    case 'event':
      return phase.event === 'rat'
    case 'dodge':
    case 'dodgeResult':
    case 'playerRoll':
    case 'playerRolling':
    case 'playerStrike':
    case 'playerHit':
    case 'ratRolling':
    case 'ratStrike':
    case 'ratHit':
      return true
    default:
      return false
  }
}

const go = (state: GameState, phase: Phase): GameState => ({
  ...state,
  phase,
  phaseId: state.phaseId + 1,
  notice: null,
})

const notify = (state: GameState, code: NoticeCode): GameState => ({
  ...state,
  notice: { code, id: (state.notice?.id ?? 0) + 1 },
})

function patchPlayer(state: GameState, patch: Partial<Player>): GameState {
  const changed = { ...currentPlayer(state), ...patch }
  return { ...state, players: state.current === 0 ? [changed, state.players[1]] : [state.players[0], changed] }
}

function patchTile(state: GameState, patch: Partial<Tile>): GameState {
  const tile = { ...currentTile(state), ...patch }
  return { ...state, tiles: { ...state.tiles, [cellKey(tile)]: tile } }
}

function moveForward(state: GameState): GameState {
  const { cell, dir } = currentPlayer(state)
  const passage = passageAt(state.tiles, cell, dir)
  if (passage === 'wall') return notify(state, 'wall')
  if (passage === 'rubble') return notify(state, 'rubble')
  if (state.movesLeft === 0) return notify(state, 'noMoves')

  const target = neighbour(cell, dir)
  if (passage === 'open') {
    return go({ ...state, movesLeft: state.movesLeft - 1 }, { name: 'walk', from: cell, to: target, dir, placed: false })
  }

  // Ciemność: gracz musi wybrać jedną z dwóch płytek, odwrotu już nie ma.
  const offer = drawOffer(state.tiles, target, dir, state.rng)
  return go({ ...state, rng: offer.rng }, { name: 'choose', target, dir, options: offer.value })
}

function placeTile(state: GameState, index: 0 | 1): GameState {
  if (state.phase.name !== 'choose') return state
  const { target, dir, options } = state.phase
  const spec = options[index]
  const lit = chance(state.rng, LIT_CHANCE[spec.kind])
  const wind = chance(lit.rng, WIND_CHANCE)
  const tile: Tile = {
    ...target,
    kind: spec.kind,
    exits: exitsFor(spec.shape, dir),
    lit: lit.value,
    windy: spec.kind === 'chamber' && !lit.value && wind.value,
    visited: spec.kind === 'corridor',
    rat: null,
    chest: null,
    items: [],
  }
  return go(
    { ...state, rng: wind.rng, tiles: { ...state.tiles, [cellKey(target)]: tile }, movesLeft: state.movesLeft - 1 },
    { name: 'walk', from: currentPlayer(state).cell, to: target, dir, placed: true },
  )
}

/**
 * Każdy ruch zmienia strach. W świetle spada, a w ciemności rośnie o tyle, ile
 * płytek dzieli gracza od najbliższych pochodni. Kto wchodzi w ciemność już
 * w totalnym lęku, traci życie.
 */
function arrive(state: GameState): GameState {
  const player = currentPlayer(state)
  const distance = distanceToLight(state.tiles, player.cell)
  const fear = distance === 0 ? Math.max(0, player.fear - FEAR_RELIEF) : Math.min(FEAR_MAX, player.fear + distance)
  const moved = patchPlayer(state, { fear })
  if (fear < FEAR_MAX) return enterTile(moved)
  if (player.fear < FEAR_MAX) {
    const next = enterTile(moved)
    return next.phase.name === 'explore' ? notify(next, 'terror') : next
  }
  return go(patchPlayer(moved, { hp: Math.max(0, player.hp - PANIC_DAMAGE) }), { name: 'panic' })
}

/** Wiatr gasi świecę, zanim gracz zobaczy, co jest w środku. W nowej komnacie losuje się wydarzenie. */
function enterTile(state: GameState): GameState {
  const tile = currentTile(state)
  if (tile.windy && currentPlayer(state).candle) return go(state, { name: 'gust' })
  if (tile.rat) return go(state, { name: 'event', event: 'rat', again: true })
  if (tile.visited) return go(state, { name: 'explore' })
  const roll = chance(state.rng, RAT_CHANCE)
  const next = { ...state, rng: roll.rng }
  return roll.value
    ? go(patchTile(next, { visited: true, rat: { hp: RAT_HP } }), { name: 'event', event: 'rat', again: false })
    : go(patchTile(next, { visited: true, chest: 'closed' }), { name: 'event', event: 'chest', again: false })
}

function nextAttack(state: GameState, attack: number, total: number, previousKey?: string): GameState {
  const key = pick(
    state.rng,
    DODGE_KEYS.filter((k) => k !== previousKey),
  )
  return go({ ...state, rng: key.rng }, { name: 'dodge', attack, total, key: key.value })
}

function rollRatDie(state: GameState): GameState {
  const roll = pick(state.rng, RAT_DIE)
  return go({ ...state, rng: roll.rng }, { name: 'ratRolling', face: roll.value })
}

function retreat(state: GameState): GameState {
  const { cell, dir } = currentPlayer(state)
  const path = pathToSafety(state.tiles, cell, turnDir(dir, 2))
  return retreatStep(state, path, 0)
}

function retreatStep(state: GameState, path: readonly Cell[], step: number): GameState {
  if (step >= path.length - 1) return collapse(state)
  const dir = DIRS.find((d) => cellKey(neighbour(path[step], d)) === cellKey(path[step + 1]))!
  return go(patchPlayer(state, { dir }), { name: 'retreat', path, step, dir })
}

/** Gracz traci przytomność. Omdlenie zabiera też cały strach. */
function collapse(state: GameState): GameState {
  return go(patchPlayer(state, { downed: true, fear: 0 }), { name: 'fall' })
}

function openChest(state: GameState): GameState {
  const { items } = currentPlayer(state)
  const slot = items.indexOf('key')
  if (slot < 0) return notify(state, 'needKey')
  return go(patchPlayer(state, { items: items.toSpliced(slot, 1) }), { name: 'unlock' })
}

function interact(state: GameState): GameState {
  const tile = currentTile(state)
  const player = currentPlayer(state)
  if (tile.items.length > 0 && player.items.length < INVENTORY_SLOTS) {
    return go(state, { name: 'pickup', item: tile.items[0] })
  }
  if (tile.chest === 'closed') return openChest(state)
  if (canRelight(state)) return go(state, { name: 'relight' })
  return tile.items.length > 0 ? notify(state, 'inventoryFull') : state
}

function endTurn(state: GameState): GameState {
  const rested = state.phase.name === 'rest' ? patchPlayer(state, { downed: false }) : state
  return go({ ...rested, current: state.current === 0 ? 1 : 0, movesLeft: MOVES_PER_TURN }, { name: 'turnIntro' })
}

/** Etap dobiegł końca sam z siebie (minął jego czas). */
function finishPhase(state: GameState): GameState {
  const { phase } = state
  switch (phase.name) {
    case 'turnIntro': {
      const player = currentPlayer(state)
      if (!player.downed) return go(state, { name: 'explore' })
      return go({ ...patchPlayer(state, { hp: player.hp + 1 }), movesLeft: 0 }, { name: 'rest' })
    }
    case 'walk':
      return arrive(patchPlayer(state, { cell: phase.to }))
    case 'event': {
      if (phase.event === 'chest') return go(state, { name: 'explore' })
      const total = randomInt(state.rng, RAT_ATTACKS_MIN, RAT_ATTACKS_MAX)
      return nextAttack({ ...state, rng: total.rng }, 1, total.value)
    }
    case 'dodge':
      return go(state, { ...phase, name: 'dodgeResult', outcome: 'tooSlow' })
    case 'dodgeResult':
      if (phase.outcome !== 'dodged') return rollRatDie(state)
      if (phase.attack < phase.total) return nextAttack(state, phase.attack + 1, phase.total, phase.key)
      return go(state, { name: 'playerRoll' })
    case 'playerRolling':
      return go(state, { name: 'playerStrike', face: phase.face })
    case 'playerStrike': {
      const hp = Math.max(0, currentTile(state).rat!.hp - phase.face)
      return go(patchTile(state, { rat: { hp } }), { name: 'playerHit', face: phase.face })
    }
    case 'playerHit':
      return currentTile(state).rat!.hp > 0
        ? rollRatDie(state)
        : go(patchTile(state, { rat: null, items: [...currentTile(state).items, 'key'] }), { name: 'ratDead' })
    case 'ratRolling':
      return go(state, { name: 'ratStrike', face: phase.face })
    case 'ratStrike': {
      const hp = Math.max(0, currentPlayer(state).hp - phase.face)
      return go(patchPlayer(state, { hp }), { name: 'ratHit', face: phase.face })
    }
    case 'ratHit':
      return currentPlayer(state).hp > 0 ? go(state, { name: 'playerRoll' }) : retreat({ ...state, movesLeft: 0 })
    case 'retreat':
      return retreatStep(patchPlayer(state, { cell: phase.path[phase.step + 1] }), phase.path, phase.step + 1)
    case 'fall':
      return go(state, { name: 'downed' })
    case 'pickup': {
      const { items } = currentTile(state)
      const picked = patchPlayer(patchTile(state, { items: items.slice(1) }), {
        items: [...currentPlayer(state).items, phase.item],
      })
      return notify(go(picked, { name: 'explore' }), 'pickedKey')
    }
    case 'unlock': {
      const opened = patchTile(state, { chest: 'open' })
      return go(patchPlayer(opened, { points: currentPlayer(state).points + 1 }), { name: 'chestOpen' })
    }
    case 'chestOpen':
      return go(patchTile(state, { chest: null }), { name: 'explore' })
    case 'panic':
      if (currentPlayer(state).hp > 0) return enterTile(state)
      return currentTile(state).rat ? retreat({ ...state, movesLeft: 0 }) : collapse({ ...state, movesLeft: 0 })
    case 'gust':
      return enterTile(patchPlayer(state, { candle: false }))
    case 'relight':
      return notify(go(patchPlayer(state, { candle: true }), { name: 'explore' }), 'candleLit')
    case 'ratDead':
      return go(state, { name: 'explore' })
    default:
      return state
  }
}

export function reduce(state: GameState, action: Action): GameState {
  const { phase } = state

  if (action.type === 'phaseEnd') {
    return action.phaseId === state.phaseId ? finishPhase(state) : state
  }

  switch (phase.name) {
    case 'title':
      return action.type === 'start' ? go(state, { name: 'turnIntro' }) : state

    case 'explore':
      switch (action.type) {
        case 'face':
          return action.dir === currentPlayer(state).dir
            ? state
            : { ...patchPlayer(state, { dir: action.dir }), notice: null }
        case 'forward':
          return moveForward(state)
        case 'interact':
          return interact(state)
        case 'useItem':
          if (currentPlayer(state).items[action.slot] !== 'key') return state
          return currentTile(state).chest === 'closed' ? openChest(state) : notify(state, 'keyNeedsChest')
        case 'endTurn':
          // Zostały ruchy? Prosimy o potwierdzenie drugim naciśnięciem.
          if (state.movesLeft > 0 && state.notice?.code !== 'confirmEnd') return notify(state, 'confirmEnd')
          return endTurn(state)
        default:
          return state
      }

    case 'walk':
      // Obrót w trakcie marszu nie przerywa go, a sterowanie jest dzięki temu płynniejsze.
      return action.type === 'face' ? patchPlayer(state, { dir: action.dir }) : state

    case 'choose':
      return action.type === 'pickTile' ? placeTile(state, action.index) : state

    case 'dodge':
      if (action.type !== 'dodgeKey') return state
      return go(state, { ...phase, name: 'dodgeResult', outcome: action.key === phase.key ? 'dodged' : 'wrongKey' })

    case 'playerRoll': {
      if (action.type !== 'roll') return state
      const roll = pick(state.rng, PLAYER_DIE)
      return go({ ...state, rng: roll.rng }, { name: 'playerRolling', face: roll.value })
    }

    case 'downed':
    case 'rest':
      return action.type === 'endTurn' ? endTurn(state) : state

    default:
      return state
  }
}

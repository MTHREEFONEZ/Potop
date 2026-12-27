import {
  DODGE_KEYS,
  DODGE_TIME_MS,
  DURATION,
  INVENTORY_SLOTS,
  LIT_CHANCE,
  MOVES_PER_TURN,
  PLAYER_DIE,
  PLAYER_MAX_HP,
  RAT_ATTACKS_MAX,
  RAT_ATTACKS_MIN,
  RAT_CHANCE,
  RAT_DIE,
  RAT_HP,
} from './config.ts'
import {
  cellKey,
  DIRS,
  drawOffer,
  exitsFor,
  keepsDungeonOpen,
  neighbour,
  passageAt,
  pathToSafety,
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
    downed: false,
  })
  return {
    rng: seed | 0,
    tiles: { [cellKey(START)]: start },
    offers: {},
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
    case 'playerHit':
    case 'ratHit':
      return DURATION.diceResult
    case 'ratDead':
      return DURATION.ratDead
    case 'retreat':
      return DURATION.retreatStep
    case 'fall':
      return DURATION.fall
    case 'chestOpen':
      return DURATION.chestOpen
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
    case 'playerHit':
    case 'ratRolling':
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

  // Ciemność: gracz wybiera jedną z dwóch płytek. Para jest zapamiętana, chyba że
  // w międzyczasie loch urósł tak, że któraś z płytek zamknęłaby go na dobre.
  const key = cellKey(target)
  const known = state.offers[key]
  if (known?.every((spec) => keepsDungeonOpen(state.tiles, target, exitsFor(spec.shape, dir)))) {
    return go(state, { name: 'choose', target, dir, options: known })
  }
  const offer = drawOffer(state.tiles, target, dir, state.rng)
  return go(
    { ...state, rng: offer.rng, offers: { ...state.offers, [key]: offer.value } },
    { name: 'choose', target, dir, options: offer.value },
  )
}

function placeTile(state: GameState, index: 0 | 1): GameState {
  if (state.phase.name !== 'choose') return state
  const { target, dir, options } = state.phase
  const spec = options[index]
  const lit = chance(state.rng, LIT_CHANCE)
  const key = cellKey(target)
  const tile: Tile = {
    ...target,
    kind: spec.kind,
    exits: exitsFor(spec.shape, dir),
    lit: lit.value,
    visited: spec.kind === 'corridor',
    rat: null,
    chest: null,
    items: [],
  }
  const offers = { ...state.offers }
  delete offers[key]
  return go(
    { ...state, rng: lit.rng, offers, tiles: { ...state.tiles, [key]: tile }, movesLeft: state.movesLeft - 1 },
    { name: 'walk', from: currentPlayer(state).cell, to: target, dir, placed: true },
  )
}

/** Gracz właśnie stanął na płytce: w nowej komnacie losuje się wydarzenie. */
function arrive(state: GameState): GameState {
  const tile = currentTile(state)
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
  if (step >= path.length - 1) return go(patchPlayer(state, { downed: true }), { name: 'fall' })
  const dir = DIRS.find((d) => cellKey(neighbour(path[step], d)) === cellKey(path[step + 1]))!
  return go(patchPlayer(state, { dir }), { name: 'retreat', path, step, dir })
}

function openChest(state: GameState): GameState {
  const player = currentPlayer(state)
  const slot = player.items.indexOf('key')
  if (slot < 0) return notify(state, 'needKey')
  const opened = patchTile(state, { chest: 'open' })
  return go(patchPlayer(opened, { items: player.items.toSpliced(slot, 1), points: player.points + 1 }), {
    name: 'chestOpen',
  })
}

function interact(state: GameState): GameState {
  const tile = currentTile(state)
  const player = currentPlayer(state)
  if (tile.items.length > 0 && player.items.length < INVENTORY_SLOTS) {
    const picked = patchTile(state, { items: tile.items.slice(1) })
    return notify(patchPlayer(picked, { items: [...player.items, tile.items[0]] }), 'pickedKey')
  }
  if (tile.chest === 'closed') return openChest(state)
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
    case 'playerRolling': {
      const hp = Math.max(0, currentTile(state).rat!.hp - phase.face)
      return go(patchTile(state, { rat: { hp } }), { name: 'playerHit', face: phase.face })
    }
    case 'playerHit':
      return currentTile(state).rat!.hp > 0
        ? rollRatDie(state)
        : go(patchTile(state, { rat: null, items: [...currentTile(state).items, 'key'] }), { name: 'ratDead' })
    case 'ratRolling': {
      const hp = Math.max(0, currentPlayer(state).hp - phase.face)
      return go(patchPlayer(state, { hp }), { name: 'ratHit', face: phase.face })
    }
    case 'ratHit':
      return currentPlayer(state).hp > 0 ? go(state, { name: 'playerRoll' }) : retreat({ ...state, movesLeft: 0 })
    case 'retreat':
      return retreatStep(patchPlayer(state, { cell: phase.path[phase.step + 1] }), phase.path, phase.step + 1)
    case 'fall':
      return go(state, { name: 'downed' })
    case 'ratDead':
    case 'chestOpen':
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
      if (action.type === 'pickTile') return placeTile(state, action.index)
      return action.type === 'cancelPick' ? go(state, { name: 'explore' }) : state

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

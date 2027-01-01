import { BOT, FEAR_MAX, INVENTORY_SLOTS, MONSTERS, PLAYER_MAX_HP, TREASURE, WEAPON_BONUS, WEAPON_SLOTS } from './config.ts'
import { cellKey, DIRS, isBreach, neighbour, passageAt, pathToHealing, sameCell, tileAt, turnDir } from './dungeon.ts'
import { belongingsOf, chantSpells, currentPlayer, currentTile, interactionOf, isGhost, isHungry, isSpell, isWeapon, nailOf, otherPlayer, preyOf, readySpells, weaponBonus } from './reducer.ts'
import { random } from './rng.ts'
import { SIGIL_LINES, type Point } from './spells.ts'
import type { Action, Cell, Dir, GameState, ItemKind, Phase, Player, Monster, SpellKind, Tile, WeaponKind } from './types.ts'

// Gracz komputerowy. Dostaje stan gry i mówi, co by teraz zrobił i po jakim namyśle. Gra na tych samych
// zasadach co człowiek: wysyła te same akcje i nie wie nic o tym, czego jeszcze nie odkryto.

export interface BotMove {
  action: Action
  /** Tyle ms bot się namyśla, licząc od ostatniej zmiany w grze. */
  after: number
  /** Dokąd najpierw dochodzi na własnych nogach: do przejścia, do środka płytki albo do ognia. */
  walk?: Errand
}

export type Errand = Dir | 'middle' | 'fire'

/** Los bota (0–1): w tej samej chwili tej samej partii zawsze taki sam, więc ?seed= powtarza też jego grę. */
const luck = ({ rng, phaseId }: GameState, salt: number): number => random(rng ^ Math.imul(phaseId * 31 + salt, 0x9e3779b1)).value

const move = (after: number, action: Action): BotMove => ({ after, action })

/** Co bot zrobi teraz; null, gdy nic – czeka, aż etap skończy się sam. */
export function botMove(state: GameState): BotMove | null {
  const { phase } = state
  switch (phase.name) {
    case 'explore':
      return explore(state)
    case 'choose':
      return layTile(state, phase)
    case 'dodge':
      return dodge(state, phase)
    case 'playerRoll':
      return move(750, { type: isHungry(state) ? 'beast' : 'roll' })
    case 'fate':
      // Płytki gwóźdź nic nie kosztuje, a dłoń poświęca tylko za najgorszy rzut.
      return move(1100, { type: phase.face <= (nailOf(state)?.through ? 1 : 3) ? 'nail' : 'roll' })
    case 'hunt':
      // Lista zaczyna się od rannego gracza, a potem są potwory, od najbliższego.
      return move(1300, { type: 'travel' })
    case 'loot': {
      const goods = belongingsOf(state.players[phase.victim])
      return move(1200, { type: 'takeLoot', index: Math.max(0, goods.findIndex((item) => wants(currentPlayer(state), item))) })
    }
    case 'stunned':
      return phase.spell ? scribble(state, phase.spell, phase.score) : pickSpell(state)
    case 'ritual':
      return scribble(state, phase.spell, phase.score)
    case 'scareWarning':
      return luck(state, 1) < BOT.alert ? move(phase.ms * (0.35 + luck(state, 2) * 0.3), { type: 'spot' }) : null
    case 'swap':
      return move(700, { type: 'swapWeapon', slot: weakestSlot(currentPlayer(state).weapons) })
    case 'portal':
      return move(400, { type: 'cancel' })
    case 'downed':
    case 'rest':
      return crawl(state)
    default:
      return null
  }
}

// ---------- Odkrywanie ----------

function explore(state: GameState): BotMove {
  if (state.notice?.code === 'confirmEnd') return move(300, { type: 'endTurn' })
  const chore = choreOf(state)
  if (chore) return { ...move(650, chore), walk: errandOf(state, chore) }
  const step = state.movesLeft > 0 ? nextStep(state) : null
  if (step === null) return move(800, { type: 'endTurn' })
  // Najpierw się obraca, a dopiero potem rusza.
  return currentPlayer(state).dir === step ? { ...move(400, { type: 'forward', dir: step }), walk: step } : move(250, { type: 'face', dir: step })
}

/** Czary rzuca się z miejsca, a do reszty trzeba podejść. */
function errandOf(state: GameState, chore: Action): Errand | undefined {
  if (chore.type === 'interact') return interactionOf(state)?.name === 'relight' ? 'fire' : 'middle'
  return chore.type === 'useItem' && currentPlayer(state).items[chore.slot] === 'key' ? 'middle' : undefined
}

/** To, co da się zrobić na miejscu: skrzynia, łup, świeca, źródło i zaklęcia. */
function choreOf(state: GameState): Action | null {
  const player = currentPlayer(state)
  const tile = currentTile(state)
  if (isHungry(state) || (state.movesLeft > 0 && preyOf(state).length > 0 && !isWounded(player))) return { type: 'beast' }
  if (tile.chest === 'closed' && player.items.includes('key')) return { type: 'useItem', slot: player.items.indexOf('key') }
  const interaction = interactionOf(state)
  switch (interaction?.name) {
    case 'take':
      // Gdy rany bolą, bierze cokolwiek leży na wierzchu, byle dostać się do źródła.
      if (wants(player, interaction.item) || (tile.healing && player.hp < PLAYER_MAX_HP)) return { type: 'interact' }
      break
    case 'swap':
      if (wants(player, interaction.item)) return { type: 'interact' }
      break
    case 'relight':
    case 'heal':
      return { type: 'interact' }
  }
  if (player.hero === 'szamanka' && !state.glow && !tile.lit && player.fear >= FEAR_MAX * 0.6) return { type: 'castLight' }
  if (state.movesLeft === 0) return null
  const spells = chantSpells(state)
  const healing = spells.find((slot) => player.items[slot] === 'healing')
  if (healing !== undefined && !tile.healing && isWounded(player)) return { type: 'useItem', slot: healing }
  // Czar śmierci zostawia na koniec tury i nie zawsze się na niego decyduje.
  const death = spells.find((slot) => player.items[slot] === 'death')
  if (death !== undefined && state.movesLeft === 1 && !otherPlayer(state).downed && luck(state, 3) < BOT.spite) return { type: 'useItem', slot: death }
  return null
}

const isWounded = ({ hp, cursed }: Player): boolean => hp <= (cursed ? 3 : 2)

const weakestSlot = (weapons: readonly WeaponKind[]): number =>
  weapons.reduce((worst, weapon, slot) => (WEAPON_BONUS[weapon] < WEAPON_BONUS[weapons[worst]] ? slot : worst), 0)

/** Czy bot chce mieć ten przedmiot. Ostatnie wolne miejsce w plecaku trzyma na klucz. */
function wants(player: Player, item: ItemKind): boolean {
  if (isWeapon(item)) {
    if (isGhost(player)) return false
    return player.weapons.length < WEAPON_SLOTS || WEAPON_BONUS[item] > WEAPON_BONUS[player.weapons[weakestSlot(player.weapons)]]
  }
  const free = INVENTORY_SLOTS - player.items.length
  return free > (item === 'key' || player.items.includes('key') ? 0 : 1)
}

/** Ile warte jest dojście na tę płytkę; im dalej, tym mniej z tego zostaje. */
function worthOf(state: GameState, tile: Tile, fresh: boolean): number {
  const player = currentPlayer(state)
  const hasKey = player.items.includes('key')
  const worth = [0]
  if (tile.chest === 'closed' && hasKey) worth.push(14)
  if (tile.healing && (player.hp < PLAYER_MAX_HP || player.cursed || player.wounds > 0)) worth.push(isWounded(player) ? 16 : player.wounds > 0 ? 8 : player.hp === 3 ? 6 : 2)
  if (!tile.monster) for (const item of tile.items) if (wants(player, item)) worth.push(item === 'key' ? (hasKey ? 3 : 11) : isSpell(item) ? 6 : 7)
  if (tile.monster) {
    const { drop, boss } = MONSTERS[tile.monster.kind]
    if (boss && daresBoss(state)) worth.push(22)
    if (drop && wants(player, drop)) worth.push(drop === 'key' ? (hasKey ? 3 : 11) : 6)
  }
  if (tile.lit && (player.fear === FEAR_MAX || (!player.candle && tile.kind === 'chamber'))) worth.push(4)
  // Ciemność kusi zdrowych: tam czekają skrzynie, potwory i łupy.
  if (fresh) worth.push(isWounded(player) ? 2 : 5)
  return Math.max(...worth)
}

/** Ile „płytek" kosztuje wejście w walkę: tym więcej, im mniej życia i im słabsza broń. Bossa boi się o wiele bardziej. */
const dangerOf = ({ hp, weapons }: Player, { kind }: Monster): number => 2 + (PLAYER_MAX_HP - hp) * 3 - Math.min(2, weapons.length) + (MONSTERS[kind].boss ? 6 : 0)

/** Śmierć bossa kończy grę, więc bot idzie na niego dopiero, gdy jest zdrowy, dobrze uzbrojony, a skarb da mu zwycięstwo. */
function daresBoss(state: GameState): boolean {
  const player = currentPlayer(state)
  const rival = state.players.find((other) => other !== player)!
  return player.hp === PLAYER_MAX_HP && player.points + TREASURE > rival.points && (weaponBonus(player) >= 4 || player.hero === 'dama' || player.beast)
}

/** Kierunek następnego kroku: ku miejscu, które najbardziej opłaca się odwiedzić. */
function nextStep(state: GameState): Dir | null {
  const { tiles } = state
  const player = currentPlayer(state)
  const open = (cell: Cell, dir: Dir) => passageAt(tiles, cell, dir) === 'open' || (isGhost(player) && isBreach(tiles, cell, dir))
  const darkOf = (cell: Cell) => DIRS.filter((dir) => passageAt(tiles, cell, dir) === 'dark')
  const routes = new Map<string, { cell: Cell; cost: number; first: Dir | null }>([[cellKey(player.cell), { cell: player.cell, cost: 0, first: null }]])
  const queue: Cell[] = [player.cell]
  for (const cell of queue) {
    const { cost, first } = routes.get(cellKey(cell))!
    for (const dir of DIRS) {
      if (!open(cell, dir)) continue
      const next = neighbour(cell, dir)
      const price = cost + 1 + (tileAt(tiles, next)!.monster ? dangerOf(player, tileAt(tiles, next)!.monster!) : 0)
      const known = routes.get(cellKey(next))
      if (known && known.cost <= price) continue
      routes.set(cellKey(next), { cell: next, cost: price, first: first ?? dir })
      queue.push(next)
    }
  }
  let best: { score: number; dir: Dir } | null = null
  for (const { cell, cost, first } of routes.values()) {
    const dark = darkOf(cell)
    const here = sameCell(cell, player.cell)
    // Na własnej płytce wszystko, co się dało, już zrobił: zostaje tylko wejście w mrok.
    if (here && dark.length === 0) continue
    const worth = here ? worthOf(state, { ...tileAt(tiles, cell)!, chest: null, items: [], healing: false, lit: false }, true) : worthOf(state, tileAt(tiles, cell)!, dark.length > 0)
    // Gdy cały loch jest odkryty, nie chodzi bez celu.
    if (worth === 0) continue
    const score = worth - cost
    if (best && best.score >= score) continue
    best = { score, dir: first ?? (dark.includes(player.dir) ? player.dir : dark[Math.floor(luck(state, 4) * dark.length)]) }
  }
  return best && best.dir
}

/** Wybiera płytkę i obrót, które zostawiają najwięcej dróg, a potem obraca ją krok po kroku. */
function layTile(state: GameState, { target, cards, card, turn }: Extract<Phase, { name: 'choose' }>): BotMove {
  let best = { card: 0, turn: 0, score: -Infinity }
  cards.forEach(({ spec, options }, index) =>
    options.forEach(({ exits }, option) => {
      let score = spec.kind === 'chamber' ? 1.5 : 0
      for (const dir of DIRS) {
        if (!exits[dir]) continue
        const next = tileAt(state.tiles, neighbour(target, dir))
        score += !next ? 1 : next.exits[turnDir(dir, 2)] ? 0.5 : -1
      }
      if (score > best.score) best = { card: index, turn: option, score }
    }),
  )
  if (best.card !== card) return move(800, { type: 'switchCard', card: best.card })
  return best.turn === turn ? move(700, { type: 'placeTile' }) : move(350, { type: 'rotate', step: 1 })
}

/** Powalony Kmicic czołga się do źródła, jeśli wystarczy mu sił. Inaczej leży i czeka. */
function crawl(state: GameState): BotMove {
  const { cell, dir, crawl: strength } = currentPlayer(state)
  const path = pathToHealing(state.tiles, cell, dir)
  if (path.length < 2 || path.length - 1 > strength) return move(1500, { type: 'endTurn' })
  const way = DIRS.find((side) => sameCell(neighbour(cell, side), path[1]))!
  return way === dir ? move(500, { type: 'forward' }) : move(300, { type: 'face', dir: way })
}

// ---------- Walka i zaklęcia ----------

/** Wciska klawisze po kolei, a czasem się myli. */
function dodge(state: GameState, { keys, held, ms }: Extract<Phase, { name: 'dodge' }>): BotMove {
  if (held.length > 0) return move(110, { type: 'dodgeKey', key: keys.find((key) => !held.includes(key))! })
  const slips = luck(state, 5) < BOT.slip
  return move(Math.min(ms * 0.6, 420 + luck(state, 6) * 420), { type: 'dodgeKey', key: slips ? '?' : keys[0] })
}

/** Ranny ucieka zwojem ozdrowienia, a zdrowy bije tym, co ma najmocniejszego, o ile się to nie zmarnuje. */
function pickSpell(state: GameState): BotMove {
  const { items, hp } = currentPlayer(state)
  const ready = readySpells(state)
  const slotOf = (spell: SpellKind) => ready.find((slot) => items[slot] === spell)
  const foe = currentTile(state).monster!
  const [pain, death, healing] = [slotOf('pain'), slotOf('death'), slotOf('healing')]
  const slot = hp <= 1 && foe.hp > 3 && healing !== undefined ? healing : foe.hp <= 2 ? (pain ?? death) : (death ?? pain)
  return slot === undefined ? move(700, { type: 'endTurn' }) : move(1000, { type: 'useItem', slot })
}

/** Rysuje znak drżącą ręką. Za pierwszym razem zdarza mu się ją oderwać. */
function scribble(state: GameState, spell: SpellKind, score: number | null): BotMove {
  const line = SIGIL_LINES[spell]
  const shaky = line.map(([x, y], i): Point => [x + Math.sin(i / 7) * 2.5, y + Math.cos(i / 9) * 2.5])
  const slips = score === null && luck(state, 7) < BOT.botch
  return move(score === null ? 2000 : 1600, { type: 'drawSpell', stroke: slips ? shaky.slice(0, Math.floor(line.length * 0.45)) : shaky })
}

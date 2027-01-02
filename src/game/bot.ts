import { BOT, RUBBLE, FEAR_MAX, GNOME_HEXES, MONSTERS, PLAYER_MAX_HP, TREASURE, WEAPON_BONUS } from './config.ts'
import { canDig, cellKey, DIRS, isBreach, neighbour, passageAt, pathToHealing, sameCell, tileAt, turnDir } from './dungeon.ts'
import { belongingsOf, buryBar, chantSpells, currentPlayer, currentTile, canWield, hasRoomFor, interactionOf, isFencing, isGhost, isHelpless, isHexed, isHungry, isSkilled, isSpell, isWeapon, nailOf, preyOf, readySpells, spellAt, victimsOf, weaponBonus, weldOf } from './reducer.ts'
import { random } from './rng.ts'
import { SIGIL_LINES, type Point } from './spells.ts'
import type { Action, Cell, Dir, GameState, ItemKind, Phase, Player, Monster, PlayerIndex, SigilKind, SpellKind, Tile, WeaponKind } from './types.ts'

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
    case 'finish':
      // Trafia w sam środek albo całkiem gubi rytm i potwór po prostu pada.
      return luck(state, 8) < BOT.fumble ? null : move(phase.lead + phase.ms / 2, { type: 'finishKey', key: phase.keys[phase.step], overlap: 1 })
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
    case 'grimoire': {
      const wanted = Math.floor(luck(state, 10) * GNOME_HEXES.length)
      return move(900, phase.choice === wanted ? { type: 'travel' } : { type: 'aimPortal', index: wanted })
    }
    case 'incant':
      return scribble(state, phase.hex, phase.score)
    case 'hex': {
      const wanted = phase.options.indexOf(rivalOf(state, phase.options))
      return move(1100, phase.choice === wanted ? { type: 'travel' } : { type: 'aimPortal', index: wanted })
    }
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

/** Klątwa należy się temu, kto prowadzi, a przy remisie temu, kto ma więcej broni. */
function rivalOf({ players }: GameState, options: readonly PlayerIndex[]): PlayerIndex {
  const threat = (index: PlayerIndex) => players[index].points * 4 + players[index].weapons.length + (players[index].hasKey ? 2 : 0)
  return options.reduce((best, index) => (threat(index) > threat(best) ? index : best))
}

// ---------- Odkrywanie ----------

function explore(state: GameState): BotMove {
  if (state.notice?.code === 'confirmEnd') return move(300, { type: 'endTurn' })
  const chore = choreOf(state)
  if (chore) return { ...move(650, chore), walk: errandOf(state, chore) }
  const player = currentPlayer(state)
  // Wierzchowiec już się zmęczył, ale własne nogi jeszcze nie.
  if (player.riding && state.movesLeft === 0 && state.spare > 0 && !player.locked) return move(600, { type: 'horn' })
  const goal = state.movesLeft > 0 ? nextStep(state) : null
  // Z siodła zasypuje tego, obok kogo przed chwilą przejechał.
  if (player.riding && buryBar(state) === null && luck(state, 9) < BOT.spite && state.players.some(({ cell, hp }) => hp > 0 && sameCell(cell, player.behind!))) return move(900, { type: 'bury' })
  if (goal === null) return move(800, { type: 'endTurn' })
  const { dir: step, far } = goal
  const passage = passageAt(state.tiles, player.cell, step)
  // Daleko jedzie, zawały rozbija z siodła, a w mrok wchodzi pieszo.
  if (player.riding && passage === 'dark') return move(600, { type: 'horn' })
  // Na kilof trzeba dwóch ruchów: z jednym czeka do następnej tury.
  if (!player.riding && !isGhost(player) && passage === 'rubble' && state.movesLeft < RUBBLE.moves) return move(800, { type: 'endTurn' })
  if (isSkilled(player, 'wernyhora') && !isHelpless(state) && !player.riding && state.horns === 0 && state.spare > 0 && passage === 'open' && far > 2) return move(700, { type: 'horn' })
  // Papug najpierw zagląda w ciemność, w którą ma wejść: to nic nie kosztuje, a potwór będzie zbity z tropu.
  if (isSkilled(player, 'papug') && player.dir === step && !state.scouted && passageAt(state.tiles, player.cell, step) === 'dark') return { ...move(600, { type: 'scout' }), walk: step }
  // Najpierw się obraca, a dopiero potem rusza.
  return currentPlayer(state).dir === step ? { ...move(400, { type: 'forward', dir: step }), walk: step } : move(250, { type: 'face', dir: step })
}

/** Czary rzuca się z miejsca, a do reszty trzeba podejść. */
function errandOf(state: GameState, chore: Action): Errand | undefined {
  if (chore.type === 'interact') return interactionOf(state)?.name === 'relight' ? 'fire' : 'middle'
  return undefined
}

/** To, co da się zrobić na miejscu: skrzynia, łup, świeca, źródło i zaklęcia. */
function choreOf(state: GameState): Action | null {
  // W cudzym ciele nie pomaga ofierze: szuka dla niej kłopotów.
  if (isHelpless(state)) return null
  const player = currentPlayer(state)
  const tile = currentTile(state)
  if (isHungry(state) || (state.movesLeft > 0 && preyOf(state).length > 0 && !isWounded(player))) return { type: 'beast' }
  const interaction = interactionOf(state)
  switch (interaction?.name) {
    case 'take':
      if (wants(player, interaction.item)) return { type: 'interact' }
      break
    case 'swap':
      if (wants(player, interaction.item)) return { type: 'interact' }
      break
    case 'unlock':
    case 'relight':
    case 'weld':
    case 'heal':
      return { type: 'interact' }
  }
  const spells = chantSpells(state)
  const healing = spells.find((slot) => spellAt(state, slot) === 'healing')
  if (healing !== undefined && !tile.healing && isWounded(player)) return { type: 'useItem', slot: healing }
  if (state.movesLeft === 0) return null
  // Klątwę zostawia sobie na ostatnie ruchy, pali na nią tylko zbędny zwój i nie zawsze chce mu się szukać księgi.
  if (player.hero === 'krasnal' && !player.locked && !player.silenced && player.items.some((item) => item !== 'healing') && state.movesLeft <= 2 && victimsOf(state).length > 0 && luck(state, 11) < BOT.spite) return { type: 'grimoire' }
  // Czar śmierci zostawia na koniec tury i nie zawsze się na niego decyduje.
  const death = spells.find((slot) => spellAt(state, slot) === 'death')
  if (death !== undefined && state.movesLeft === 1 && victimsOf(state).length > 0 && luck(state, 3) < BOT.spite) return { type: 'useItem', slot: death }
  return null
}

const isWounded = ({ hp, cursed }: Player): boolean => hp <= (cursed ? 3 : 2)

const weakestSlot = (weapons: readonly WeaponKind[]): number =>
  weapons.reduce((worst, weapon, slot) => (WEAPON_BONUS[weapon] < WEAPON_BONUS[weapons[worst]] ? slot : worst), 0)

/** Czy bot chce mieć ten przedmiot: bierze wszystko, na co ma miejsce, a słabszą broń zamienia na lepszą. */
const wants = (player: Player, item: ItemKind): boolean =>
  hasRoomFor(player, item) || weldOf(player, item) !== null || (isWeapon(item) && canWield(player, item) && WEAPON_BONUS[item] > WEAPON_BONUS[player.weapons[weakestSlot(player.weapons)]])

/** Ile warte jest dojście na tę płytkę; im dalej, tym mniej z tego zostaje. */
function worthOf(state: GameState, tile: Tile, fresh: boolean): number {
  const player = currentPlayer(state)
  const { hasKey } = player
  if (isHelpless(state)) return tile.monster ? 20 : fresh ? 8 : 0
  const worth = [0]
  if (tile.chest === 'closed' && hasKey) worth.push(14)
  if (tile.healing && (player.hp < PLAYER_MAX_HP || player.cursed || player.wounds > 0 || isHexed(player))) worth.push(isWounded(player) ? 16 : player.wounds > 0 || player.locked ? 8 : player.hp === 3 ? 6 : 2)
  if (!tile.monster) for (const item of tile.items) if (wants(player, item)) worth.push(item === 'key' ? (hasKey ? 3 : 11) : isSpell(item) ? 6 : 7)
  if (tile.monster) {
    const { drop, boss } = MONSTERS[tile.monster.kind]
    if (boss && daresBoss(state)) worth.push(22)
    if (drop && wants(player, drop)) worth.push(drop === 'key' ? (hasKey ? 3 : 11) : 6)
  }
  // Po ogień wraca dopiero, gdy naprawdę się boi, a w drodze na bossa wcale. Inaczej krążyłby bez końca między pochodnią a przeciągiem.
  if (tile.lit && !huntsBoss(state) && (player.fear === FEAR_MAX || (!player.candle && player.hero !== 'spawacz' && player.fear >= FEAR_MAX / 2 && !player.beast && !isFencing(player)))) worth.push(4)
  // Ciemność kusi zdrowych: tam czekają skrzynie, potwory i łupy.
  if (fresh) worth.push(isWounded(player) ? 2 : 5)
  return Math.max(...worth)
}

/** Ile „płytek" kosztuje wejście w walkę: tym więcej, im mniej życia i im słabsza broń. Bossa boi się o wiele bardziej. */
const dangerOf = ({ hp, weapons }: Player, { kind }: Monster): number => 2 + (PLAYER_MAX_HP - hp) * 3 - Math.min(2, weapons.length) + (MONSTERS[kind].boss ? 6 : 0)

/** Śmierć bossa kończy grę, więc bot idzie na niego dopiero, gdy jest zdrowy, dobrze uzbrojony, a skarb da mu zwycięstwo. */
function daresBoss(state: GameState): boolean {
  const player = currentPlayer(state)
  const ahead = state.players.every((other) => other === player || player.points + TREASURE > other.points)
  return player.hp === PLAYER_MAX_HP && ahead && (weaponBonus(player) >= 4 || player.hero === 'dama' || player.beast)
}

/** Czy bot wie, gdzie jest boss, i właśnie na niego idzie. */
const huntsBoss = (state: GameState): boolean => daresBoss(state) && Object.values(state.tiles).some(({ monster }) => monster !== null && MONSTERS[monster.kind].boss)

/** Tyle „płytek" kosztuje bota przekopanie się przez zawał. */
const DIGGING = 3

/** Czy zza gruzu, gdy już się go odkopie, da się przejść dalej w tę stronę. */
const leavesRubble = (tiles: GameState['tiles'], cell: Cell, dir: Dir): boolean => {
  const [tile, next] = [tileAt(tiles, cell)!, tileAt(tiles, neighbour(cell, dir))]
  return !!tile.rubble && tile.exits[dir] && !!next?.exits[turnDir(dir, 2)]
}

/** Kierunek następnego kroku: ku miejscu, które najbardziej opłaca się odwiedzić. `far` – ile płytek do niego. */
function nextStep(state: GameState): { dir: Dir; far: number } | null {
  const { tiles } = state
  const player = currentPlayer(state)
  const open = (cell: Cell, dir: Dir) => passageAt(tiles, cell, dir) === 'open' || (isGhost(player) && isBreach(tiles, cell, dir)) || canDig(tiles, cell, dir) || leavesRubble(tiles, cell, dir)
  const darkOf = (cell: Cell) => DIRS.filter((dir) => passageAt(tiles, cell, dir) === 'dark')
  const routes = new Map<string, { cell: Cell; cost: number; far: number; first: Dir | null }>([[cellKey(player.cell), { cell: player.cell, cost: 0, far: 0, first: null }]])
  const queue: Cell[] = [player.cell]
  for (const cell of queue) {
    const { cost, far, first } = routes.get(cellKey(cell))!
    for (const dir of DIRS) {
      if (!open(cell, dir)) continue
      const next = neighbour(cell, dir)
      const price = cost + 1 + (!isGhost(player) && !player.riding && canDig(tiles, cell, dir) ? DIGGING : 0) + (tileAt(tiles, next)!.monster ? dangerOf(player, tileAt(tiles, next)!.monster!) : 0)
      const known = routes.get(cellKey(next))
      if (known && known.cost <= price) continue
      routes.set(cellKey(next), { cell: next, cost: price, far: far + 1, first: first ?? dir })
      queue.push(next)
    }
  }
  let best: { score: number; dir: Dir; far: number } | null = null
  for (const { cell, cost, far, first } of routes.values()) {
    const dark = darkOf(cell)
    const here = sameCell(cell, player.cell)
    // Na własnej płytce wszystko, co się dało, już zrobił: zostaje tylko wejście w mrok.
    if (here && dark.length === 0) continue
    const worth = here ? worthOf(state, { ...tileAt(tiles, cell)!, chest: null, items: [], healing: false, lit: false }, true) : worthOf(state, tileAt(tiles, cell)!, dark.length > 0)
    // Gdy cały loch jest odkryty, nie chodzi bez celu.
    if (worth === 0) continue
    const score = worth - cost
    if (best && best.score >= score) continue
    best = { score, far, dir: first ?? (dark.includes(player.dir) ? player.dir : dark[Math.floor(luck(state, 4) * dark.length)]) }
  }
  return best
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
  // Przez gruz się nie przeczołga.
  if (passageAt(state.tiles, cell, way) !== 'open') return move(1500, { type: 'endTurn' })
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
  const { hp } = currentPlayer(state)
  const ready = readySpells(state)
  const slotOf = (spell: SpellKind) => ready.find((slot) => spellAt(state, slot) === spell)
  const foe = currentTile(state).monster!
  const [pain, death, healing] = [slotOf('pain'), slotOf('death'), slotOf('healing')]
  const slot = hp <= 1 && foe.hp > 3 && healing !== undefined ? healing : foe.hp <= 2 ? (pain ?? death) : (death ?? pain)
  return slot === undefined ? move(700, { type: 'endTurn' }) : move(1000, { type: 'useItem', slot })
}

/** Rysuje znak drżącą ręką. Za pierwszym razem zdarza mu się ją oderwać. */
function scribble(state: GameState, spell: SigilKind, score: number | null): BotMove {
  const line = SIGIL_LINES[spell]
  const shaky = line.map(([x, y], i): Point => [x + Math.sin(i / 7) * 2.5, y + Math.cos(i / 9) * 2.5])
  const slips = score === null && luck(state, 7) < BOT.botch
  return move(score === null ? 2000 : 1600, { type: 'drawSpell', stroke: slips ? shaky.slice(0, Math.floor(line.length * 0.45)) : shaky })
}

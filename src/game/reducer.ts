import {
  BAYONET,
  BEAST_DIE,
  BEAST_KILLS,
  CRAWL_STEPS,
  CURSE,
  DEFAULT_WORLD,
  DODGE_KEYS,
  DURATION,
  FEAR_CANDLE,
  FEAR_MAX,
  FEAR_PENALTY,
  FEAR_RELIEF,
  FENCER_DIE,
  FINISH,
  FINISHERS,
  FORESEEN_TILES,
  GHOST_DIE,
  HANDS,
  HANGOVER,
  HERO_RULES,
  LIGHTS,
  MONSTERS,
  MOST_PLAYERS,
  PANIC_MAX,
  PANIC_STEP,
  PERCH_HEAL,
  PLAYER_DIE,
  PLAYER_MAX_HP,
  PREY_HP,
  PROWL_STEPS,
  RAPID,
  REACTION,
  TREASURE,
  SCARE,
  SCARE_CHANCE,
  SCARE_DAMAGE,
  SCARE_TIME,
  SHOT_DAMAGE,
  SPELL_ACCURACY,
  SPELL_TIME_BONUS,
  SPELLS,
  STUN_TIME,
  WEAPON_BONUS,
  WIND_CHANCE,
} from './config.ts'
import {
  canCrawlOut,
  cellKey,
  DIRS,
  distanceToLight,
  drawTiles,
  huntPath,
  isBreach,
  neighbour,
  passageAt,
  pathBetween,
  pathToHealing,
  pathToSafety,
  portalsOf,
  pouncePath,
  prowlPaths,
  sameCell,
  stepsBetween,
  tileAt,
  turnDir,
} from './dungeon.ts'
import { encountersLeft } from './encounters.ts'
import { chance, pick, pickWeighted, randomInt } from './rng.ts'
import { judge, type Point } from './spells.ts'
import type {
  Action,
  Attacker,
  BodyKind,
  Cell,
  Dir,
  DodgeOutcome,
  GameState,
  HeroKind,
  ItemKind,
  MonsterKind,
  NoticeCode,
  Phase,
  Player,
  PlayerIndex,
  Prey,
  Prowl,
  ScareKind,
  SpellKind,
  Tile,
  Tiles,
  WeaponKind,
  World,
} from './types.ts'

const START: Cell = { x: 0, y: 0 }
export const HEROES: readonly HeroKind[] = ['kmicic', 'szamanka', 'dama', 'lowca', 'papug']

/** Najbliższa wolna postać na kole, licząc w prawo (`step` 1) albo w lewo (−1). */
export function nextHero(from: HeroKind, step: 1 | -1, chosen: readonly HeroKind[]): HeroKind {
  for (let i = 1; i < HEROES.length; i++) {
    const hero = HEROES[(HEROES.indexOf(from) + step * i + HEROES.length * i) % HEROES.length]
    if (!chosen.includes(hero)) return hero
  }
  return from
}
export const MONSTER_KINDS = Object.keys(MONSTERS) as MonsterKind[]
const SCARE_KINDS: readonly ScareKind[] = ['wraith', 'hands', 'maw']
/** Skąd może nadejść zjawa: z lewej, z prawej albo zza pleców. */
const SCARE_SIDES = [-1, 1, 2] as const

/** Nowy gracz na starcie; pierwszy patrzy na północ, a każdy następny w inną stronę. */
const newPlayer = (hero: HeroKind, dir: Dir): Player => ({
  hero,
  cell: START,
  dir,
  heading: dir,
  hp: PLAYER_MAX_HP,
  items: [],
  weapons: [],
  hasKey: false,
  points: 0,
  fear: 0,
  panic: 0,
  candle: true,
  downed: false,
  crawl: 0,
  cursed: false,
  mauled: false,
  beast: false,
  wounds: 0,
  kills: 0,
  hangover: 0,
})
const FACINGS: readonly Dir[] = [0, 2, 1, 3]

const lineUp = (count: number): Player[] => HEROES.slice(0, Math.max(1, Math.min(MOST_PLAYERS, count))).map((hero, index) => newPlayer(hero, FACINGS[index]))

export function createGame(seed: number, world: World = DEFAULT_WORLD): GameState {
  const start: Tile = {
    ...START,
    kind: 'chamber',
    exits: [true, true, true, true],
    portal: null,
    healing: true,
    lit: true,
    windy: false,
    visited: true,
    monster: null,
    chest: null,
    items: [],
  }
  const players = lineUp(2)
  return {
    rng: seed | 0,
    world,
    tiles: { [cellKey(START)]: start },
    players,
    bot: BOT_INDEX,
    current: 0,
    movesLeft: movesOf(players[0]),
    prowling: false,
    met: {},
    glow: null,
    spent: [],
    nailed: false,
    blinded: false,
    scouted: false,
    phase: { name: 'title' },
    phaseId: 0,
    notice: null,
  }
}

/** W grze z botem: którym graczem jest człowiek, a którym bot. */
export const HUMAN: PlayerIndex = 0
const BOT_INDEX: PlayerIndex = 1

/** Czy gra teraz bot: człowiek może wtedy tylko patrzeć. */
export const isBotTurn = ({ current, bot, phase }: GameState): boolean => current === bot && !isIntro(phase)

/** Czy kilka osób gra na zmianę przy jednym komputerze. */
export const isHotseat = ({ bot, players }: GameState): boolean => bot === null && players.length > 1

/** Gra oczami człowieka, gdy tura jest cudza: stoi na swoim miejscu, rozgląda się i nic więcej nie może. */
export const idleState = (state: GameState): GameState => ({ ...state, current: HUMAN, movesLeft: 0, phase: { name: 'explore' }, phaseId: -2, spent: [], notice: null })

/** Kto wygrywa: gracz z największą liczbą punktów; null – remis na pierwszym miejscu. */
export const winnerOf = ({ players }: GameState): PlayerIndex | null => {
  const most = Math.max(...players.map(({ points }) => points))
  const best = players.flatMap(({ points }, index) => (points === most ? [index as PlayerIndex] : []))
  return best.length === 1 ? best[0] : null
}

export const currentPlayer = (state: GameState): Player => state.players[state.current]

export const currentTile = (state: GameState): Tile => tileAt(state.tiles, currentPlayer(state).cell)!

export const isWeapon = (item: ItemKind): item is WeaponKind => item in WEAPON_BONUS

/** Ile ruchów ma postać w swojej turze oraz ile uniesie broni i zaklęć. */
export const movesOf = ({ hero }: Player): number => HERO_RULES[hero].moves
export const weaponRoom = ({ hero }: Player): number => HERO_RULES[hero].weapons
export const spellRoom = ({ hero }: Player): number => HERO_RULES[hero].spells

/** Czarna dama uniesie każdą broń oprócz topora. */
export const canWield = (player: Player, weapon: WeaponKind): boolean => !(isGhost(player) && weapon === 'axe')

/** Czy na tę rzecz jest jeszcze wolne miejsce. */
export const hasRoomFor = (player: Player, item: ItemKind): boolean =>
  item === 'key' ? !player.hasKey : isWeapon(item) ? canWield(player, item) && player.weapons.length < weaponRoom(player) : player.items.length < spellRoom(player)

export const isSpell = (item: ItemKind | undefined): item is SpellKind => item !== undefined && item in SPELLS

export const isScare = (attacker: Attacker): attacker is ScareKind => !(attacker in MONSTERS)

/** Broń, którą gracz naprawdę utrzyma: każda przebita dłoń odkłada jedną, najpierw słabszą. */
export const usableWeapons = (player: Player): readonly WeaponKind[] => {
  const idle = idleSlots(player)
  return player.weapons.filter((_, slot) => !idle.includes(slot))
}
/** Miejsca na broń, których przebite dłonie już nie obsłużą: najpierw puste, a potem te ze słabszą bronią. */
export const idleSlots = ({ hero, weapons, wounds }: Player): readonly number[] =>
  Array.from({ length: HERO_RULES[hero].weapons }, (_, slot) => slot)
    .toSorted((a, b) => (weapons[a] ? WEAPON_BONUS[weapons[a]] : 0) - (weapons[b] ? WEAPON_BONUS[weapons[b]] : 0) || b - a)
    .slice(0, wounds)

/** O ile ta broń podnosi obrażenia właśnie tego gracza: bestii wcale, a na bagnecie Papuga dwa razy bardziej. */
export const bonusOf = ({ hero, beast }: Player, weapon: WeaponKind): number => (beast ? 0 : WEAPON_BONUS[weapon] * (hero === 'papug' ? BAYONET : 1))

/** Premia do obrażeń ze wszystkich broni, które gracz utrzyma. */
export const weaponBonus = (player: Player): number =>
  usableWeapons(player).reduce((sum, weapon) => sum + bonusOf(player, weapon), 0)

/** To, co gracz trzyma w walce. Papug ma pistolet z bagnetem, a na bagnecie czasem jeszcze broń. */
export type Wielded = WeaponKind | 'knife' | 'claws' | 'pistol' | `pistol-${WeaponKind}`

/** Czym gracz walczy: najsilniejszą bronią, zwykłym nożem, pazurami albo bagnetem. */
export function wieldedBy(player: Player): Wielded {
  if (player.beast) return 'claws'
  if (isFencing(player)) return 'sword'
  const best = bestWeapon(usableWeapons(player))
  if (player.hero === 'papug') return best ? `pistol-${best}` : 'pistol'
  return best ?? (isGhost(player) ? 'claws' : 'knife')
}

/** Które ciało widać: postać czy bestię. */
export const bodyOf = ({ hero, beast }: Player): BodyKind => (beast ? 'bestia' : hero)

/** Najsilniejsza noszona broń – ją gracz trzyma w ręce podczas walki. */
export const bestWeapon = (weapons: readonly WeaponKind[]): WeaponKind | undefined =>
  weapons.toSorted((a, b) => WEAPON_BONUS[b] - WEAPON_BONUS[a])[0]

/** Fechmistrz: Kmicic z mieczem odkłada świecę i walczy dwiema szablami naraz. */
export const isFencing = ({ hero, weapons }: Player): boolean => hero === 'kmicic' && weapons.includes('sword')

/** Czarna dama jest duchem: przenika przez mury, ale topór jest dla niej za ciężki. */
export const isGhost = ({ hero }: Player): boolean => hero === 'dama'

/** Ściany i zawały, przez które przejdzie teraz aktywny gracz. */
export function breachesOf(state: GameState): readonly Dir[] {
  const player = currentPlayer(state)
  return isGhost(player) ? DIRS.filter((dir) => isBreach(state.tiles, player.cell, dir)) : []
}

/** Druga kostka, którą gracz dorzuca do każdego ataku: czworościenna, a u bestii sześcienna. */
export const extraDieOf = (player: Player): readonly number[] | null => (player.beast ? BEAST_DIE : isFencing(player) ? FENCER_DIE : isGhost(player) ? GHOST_DIE : null)

/** Jaki gwóźdź Łowca może teraz wbić: w pierwszą zdrową dłoń, a drugi raz w tej samej walce już na wylot. Null – żaden. */
export function nailOf(state: GameState): { hand: 'right' | 'left'; through: boolean } | null {
  const { hero, beast, wounds } = currentPlayer(state)
  if (hero !== 'lowca' || beast || wounds >= HANDS) return null
  return { hand: wounds === 0 ? 'right' : 'left', through: state.nailed }
}

/** Gracz stoi na nogach i ledwie żyje. */
const isBleeding = ({ hp, downed }: Player): boolean => hp === PREY_HP && !downed

/** Gracz, na którego może polować bestia. Kogo już rozszarpała, tego zostawia, aż się uzdrowi. */
const isPrey = (player: Player): boolean => isBleeding(player) && !player.mauled

/** Jedyny ranny to ktoś, kogo bestia już rozszarpała: gracz dowiaduje się, czemu nie może go zaatakować. */
const isSpared = (player: Player): boolean => isBleeding(player) && player.mauled

/** Czy w Łowcy budzi się bestia: ktoś ledwie żyje albo dość już przeciwników padło. */
export const isHungry = (state: GameState): boolean => {
  const { hero, beast, kills, hangover } = currentPlayer(state)
  return hero === 'lowca' && !beast && hangover === 0 && (kills >= BEAST_KILLS || othersOf(state).some(isPrey))
}

/** Pasy krwi, które widzi bestia: najpierw do rannych graczy, potem do ujawnionych potworów, od najbliższego. */
export function preyOf(state: GameState): readonly Prey[] {
  const { beast, cell, dir } = currentPlayer(state)
  if (!beast) return []
  const route = (to: Cell) => pouncePath(state.tiles, cell, to, dir)
  const nearest = (a: Prey, b: Prey) => a.path.length - b.path.length
  const monsters = Object.values(state.tiles)
    .filter((tile) => tile.monster && !sameCell(tile, cell))
    .map((tile): Prey => ({ path: route(tile), victim: null }))
  const wounded = otherIndexes(state)
    .filter((index) => isPrey(state.players[index]))
    .map((victim): Prey => ({ path: route(state.players[victim].cell), victim }))
  return [...wounded.toSorted(nearest), ...monsters.toSorted(nearest)]
}

/** Pasy krwi, które teraz widać, i ten, za którym bestia pobiegnie; −1 – jeszcze nie wybrała. */
export function trailsOf(state: GameState): { trails: readonly Prey[]; chosen: number } {
  const { phase } = state
  if (phase.name === 'hunt') return { trails: phase.options, chosen: phase.choice }
  if (phase.name === 'pounce') return { trails: [phase], chosen: 0 }
  if (phase.name !== 'explore' || !currentPlayer(state).beast) return NO_TRAILS
  if (known?.state !== state) known = { state, seen: { trails: preyOf(state), chosen: -1 } }
  return known.seen
}
const NO_TRAILS = { trails: [], chosen: -1 } as const
/** Ostatnio policzone pasy: obraz pyta o nie w każdej klatce, a zmieniają się tylko ze stanem gry. */
let known: { state: GameState; seen: { trails: readonly Prey[]; chosen: number } } | null = null

/** Wszystko, co gracz ma przy sobie: broń, zaklęcia i klucz. Po tych numerach wybiera się łup i rzecz do wyrzucenia. */
export const belongingsOf = ({ weapons, items, hasKey }: Player): readonly ItemKind[] => [...weapons, ...items, ...(hasKey ? (['key'] as const) : [])]

/** Co zmieni się u gracza, gdy straci rzecz o tym numerze. */
function without({ weapons, items }: Player, index: number): Partial<Player> {
  if (index < weapons.length) return { weapons: weapons.toSpliced(index, 1) }
  return index < weapons.length + items.length ? { items: items.toSpliced(index - weapons.length, 1) } : { hasKey: false }
}

/** Co zmieni się u gracza, gdy schowa tę rzecz. */
const withItem = ({ weapons, items }: Player, item: ItemKind): Partial<Player> =>
  item === 'key' ? { hasKey: true } : isWeapon(item) ? { weapons: [...weapons, item] } : { items: [...items, item] }

/** Miejsca w plecaku ze zwojami, które przechodzą `fits`, po jednym na każdy rodzaj zaklęcia. */
const spellSlots = (state: GameState, fits: (spell: SpellKind, slot: number) => boolean): number[] => {
  const seen = new Set<SpellKind>()
  return currentPlayer(state).items.flatMap((item, slot) => {
    if (!isSpell(item) || seen.has(item) || !fits(item, slot)) return []
    seen.add(item)
    return [slot]
  })
}

/** Zaklęcia, które można teraz rzucić na potwora. */
export const readySpells = (state: GameState): number[] => spellSlots(state, (_, slot) => !state.spent.includes(slot))

/** Zaklęcia, które działają też poza walką. */
export const chantSpells = (state: GameState): number[] => spellSlots(state, (spell) => SPELLS[spell].anywhere)

/** Tyle strach zabiera graczowi z rzutu kostką. */
export const fearPenalty = ({ fear }: Player): number => (fear >= FEAR_MAX ? FEAR_PENALTY : 0)

/** Obrażenia z rzutu gracza: obie kostki, osłabione pełnym strachem i przebitymi dłońmi, i premia z broni. */
export const damageOf = (player: Player, { face, extra }: { face: number; extra: number | null }): number =>
  Math.max(0, face + (extra ?? 0) - fearPenalty(player) - player.wounds) + weaponBonus(player)

/** Czas na reakcję na zjawę: tym krótszy, im pełniejszy jest pasek paniki. */
export function scareTime(player: Player, [calm, panicked]: readonly [number, number]): number {
  return Math.round(calm + (panicked - calm) * (player.panic / PANIC_MAX))
}

/** Ile czasu na unik daje dany przeciwnik. */
export function dodgeTime(player: Player, attacker: Attacker): number {
  if (isScare(attacker)) return scareTime(player, SCARE_TIME.dodge)
  return Math.max(REACTION.least, REACTION.ms - (MONSTERS[attacker].hp - REACTION.hp) * REACTION.perHp)
}

const indexesOf = (state: GameState): PlayerIndex[] => state.players.map((_, index) => index as PlayerIndex)

/** Gracze, którzy teraz nie mają tury. */
export const otherIndexes = (state: GameState): PlayerIndex[] => indexesOf(state).filter((index) => index !== state.current)
const othersOf = (state: GameState): Player[] => otherIndexes(state).map((index) => state.players[index])

/** Czy gracz trzyma płonącą świecę; leżącego jej światło nie sięga. */
export const givesLight = ({ candle, downed, beast }: Player): boolean => candle && !downed && !beast

/** Gracz z płonącą świecą, który stoi na tym samym polu; null, gdy nikogo takiego nie ma. */
export const lenderOf = (state: GameState): PlayerIndex | null => {
  const { cell } = currentPlayer(state)
  return otherIndexes(state).find((index) => sameCell(state.players[index].cell, cell) && givesLight(state.players[index])) ?? null
}

/**
 * Ogień, od którego gracz zapali świecę: czerwony krąg na starcie, pochodnie w komnacie
 * albo świeca innego gracza. Szamanka w każdym miejscu poradzi sobie czarami.
 */
export function fireNearby(state: GameState): 'circle' | 'torches' | 'player' | 'magic' | null {
  const { cell, hero } = currentPlayer(state)
  const tile = currentTile(state)
  if (sameCell(cell, START)) return 'circle'
  if (tile.kind === 'chamber' && tile.lit) return 'torches'
  if (lenderOf(state) !== null) return 'player'
  return hero === 'szamanka' ? 'magic' : null
}

/** Fechmistrz ma zajęte obie ręce, a bestia łapy, więc świecy nie zapalą. */
export const canRelight = (state: GameState): boolean => {
  const player = currentPlayer(state)
  return !player.candle && !player.beast && !isFencing(player) && fireNearby(state) !== null
}

/** Co zrobi klawisz E: czynności ustawione od najważniejszej. */
export type Interaction =
  | { name: 'take'; item: ItemKind }
  | { name: 'unlock' }
  | { name: 'relight' }
  | { name: 'heal' }
  | { name: 'swap'; item: WeaponKind }
  | { name: 'locked' }
  | { name: 'full' }
  | { name: 'noGrip' }

export function interactionOf(state: GameState): Interaction | null {
  const tile = currentTile(state)
  const player = currentPlayer(state)
  // Wyrzucone rzeczy nie mogą zasłonić skrzyni, źródła ani ognia, więc podnosi się je dopiero na końcu.
  if (tile.chest === 'closed' && player.hasKey) return { name: 'unlock' }
  if (tile.healing && (player.hp < PLAYER_MAX_HP || player.cursed || player.wounds > 0)) return { name: 'heal' }
  if (canRelight(state)) return { name: 'relight' }
  const fits = tile.items.find((item) => hasRoomFor(player, item))
  if (fits) return { name: 'take', item: fits }
  const spare = bestWeapon(tile.items.filter(isWeapon).filter((weapon) => canWield(player, weapon)))
  if (spare) return { name: 'swap', item: spare }
  if (tile.chest === 'closed') return { name: 'locked' }
  if (tile.items.length === 0) return null
  return { name: tile.items.every(isWeapon) ? 'noGrip' : 'full' }
}

/** Ile trwa przejście na sąsiednią płytkę: w mrok i przez mur idzie się ostrożniej. */
export const walkTime = ({ placed, breach }: Extract<Phase, { name: 'walk' }>): number => (placed || breach ? DURATION.walkNewTile : DURATION.walk)

/** Ile trwa etap, który kończy się sam; null = czekamy na gracza. */
export function phaseDuration(phase: Phase): number | null {
  switch (phase.name) {
    case 'plunge':
      return DURATION.plunge
    case 'sack':
      return phase.chosen.length === 0 ? DURATION.sackFirst : DURATION.sackNext
    case 'heroes':
      return phase.plan ? DURATION.botAim : null
    case 'possess':
      return DURATION.possess
    case 'rouse':
      return DURATION.rouse
    case 'wake':
      return DURATION.wake
    case 'turnIntro':
      return DURATION.turnIntro
    case 'walk':
      return walkTime(phase)
    case 'event':
      return phase.event === 'chest' ? DURATION.eventChest : phase.boss ? DURATION.eventBoss : DURATION.eventMonster
    case 'dodge':
    case 'stunned':
    case 'scareWarning':
      return phase.ms
    case 'dodgeResult':
      if (phase.rapid) return phase.outcome !== 'dodged' ? DURATION.rapidFailed : phase.attack === phase.total ? DURATION.rapidWon : DURATION.rapidNext
      if (phase.outcome !== 'dodged') return DURATION.dodgeFailed
      return phase.attack === phase.total ? DURATION.dodgeWon : DURATION.dodgeResult
    case 'playerRolling':
    case 'foeRolling':
      return DURATION.diceRoll
    case 'playerStrike':
      return DURATION.playerStrike
    case 'foeStrike':
      return DURATION.foeStrike
    case 'playerHit':
    case 'foeHit':
      return DURATION.diceResult
    case 'spellCast':
      return DURATION.spellCast
    case 'spellHit':
      return DURATION.spellHit
    case 'ritualCast':
      return DURATION.spellCast
    case 'curseStrike':
      return DURATION.curseStrike
    case 'curseBite':
      return DURATION.curseBite
    case 'nail':
      return phase.through ? DURATION.nailThrough : DURATION.nail
    case 'morph':
      return phase.into === 'beast' ? DURATION.morphBeast : DURATION.morphHuman
    case 'pounce':
      return DURATION.pounceStep
    case 'maul':
      return DURATION.maul
    case 'batFlight':
      return DURATION.batMorph + flightTime(phase.path)
    case 'batLand':
      return DURATION.batLand
    case 'aim':
      return DURATION.aim
    case 'shot':
      return DURATION.shot
    case 'finish':
      return phase.lead + phase.ms
    case 'blow':
      return phase.step === phase.keys.length - 1 ? DURATION.lastBlow : DURATION.blow
    case 'gore':
      return DURATION.gore
    case 'foeDead':
      return MONSTERS[phase.kind].boss ? DURATION.bossDead : phase.torn ? DURATION.foeTorn : DURATION.foeDead
    case 'trophy':
      return DURATION.trophy
    case 'retreat':
      return DURATION.retreatStep
    case 'fall':
      return DURATION.fall
    case 'rise':
      return DURATION.rise
    case 'pickup':
      return DURATION.pickup
    case 'unlock':
      return DURATION.unlock
    case 'chestOpen':
      return DURATION.chestOpen
    case 'scareLeap':
      return DURATION.scareLeap
    case 'scareHit':
      return DURATION.scareHit
    case 'scareGone':
      return DURATION.scareGone
    case 'gust':
      return DURATION.gust
    case 'glow':
      return DURATION.glow
    case 'scout':
      return DURATION.scout
    case 'lure':
      return DURATION.lure
    case 'glide':
      return DURATION.glideStart + glideTime(phase.path)
    case 'perch':
      return DURATION.perch
    case 'crawl':
      return DURATION.crawl
    case 'relight':
      return DURATION.relight
    case 'heal':
      return phase.rising ? DURATION.healRising : DURATION.heal
    case 'portalIn':
      return DURATION.portalIn
    case 'portalOut':
      return DURATION.portalOut
    case 'prowl':
      return DURATION.prowlIntro + DURATION.prowlStep * Math.max(...phase.moves.map(({ path }) => path.length - 1)) + DURATION.prowlEnd
    default:
      return null
  }
}

/** Czy to jeszcze ekran przed grą. */
export const isIntro = ({ name }: Phase): boolean => INTRO.has(name)
const INTRO: ReadonlySet<Phase['name']> = new Set<Phase['name']>(['title', 'plunge', 'sack', 'heroes', 'possess', 'world', 'rouse'])

/** Czy powalony Kmicic ma jeszcze siły się czołgać; może się wtedy rozglądać. */
export const canCrawl = (state: GameState): boolean =>
  (state.phase.name === 'downed' || state.phase.name === 'rest') && currentPlayer(state).crawl > 0

/** Czy obecny etap to starcie z potworem albo zjawą (HUD pokazuje wtedy panel walki). */
export function isCombat(phase: Phase): boolean {
  switch (phase.name) {
    case 'event':
      return phase.event === 'monster'
    case 'dodge':
    case 'dodgeResult':
    case 'playerRoll':
    case 'playerRolling':
    case 'fate':
    case 'nail':
    case 'playerStrike':
    case 'playerHit':
    case 'stunned':
    case 'spellCast':
    case 'spellHit':
    case 'foeRolling':
    case 'foeStrike':
    case 'foeHit':
    case 'aim':
    case 'shot':
      return true
    case 'glow':
    case 'morph':
      return phase.fighting
    default:
      return false
  }
}

/** Czy trwa wykończeniówka: potwór nie ma już życia, a panel walki ustępuje miejsca klawiszom. */
export const isFinisher = ({ name }: Phase): boolean => name === 'finish' || name === 'blow' || name === 'gore'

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

function patchPlayer(state: GameState, patch: Partial<Player>, index: number = state.current): GameState {
  return { ...state, players: state.players.map((player, i) => (i === index ? { ...player, ...patch } : player)) }
}

function patchTile(state: GameState, patch: Partial<Tile>, cell: Cell = currentPlayer(state).cell): GameState {
  const tile = { ...tileAt(state.tiles, cell)!, ...patch }
  return { ...state, tiles: { ...state.tiles, [cellKey(tile)]: tile } }
}

/** Worek już wisi: człowiek wybiera sam, a bot upatruje sobie jedną z wolnych postaci. */
function beginChoice(state: GameState, choice: HeroKind, chosen: readonly HeroKind[]): GameState {
  if (chosen.length !== state.bot) return go(state, { name: 'heroes', choice, chosen, plan: null })
  const plan = pick(state.rng, HEROES.filter((hero) => !chosen.includes(hero)))
  return go({ ...state, rng: plan.rng }, { name: 'heroes', choice, chosen, plan: plan.value })
}

/** Wybrana postać jest już w worku: spada następny albo, gdy wybrali wszyscy, przychodzi pora na ustawienia świata. */
function endChoice(state: GameState, choice: HeroKind, chosen: readonly HeroKind[]): GameState {
  const taken = [...chosen, choice]
  const next = patchPlayer(state, { hero: choice }, chosen.length)
  if (taken.length === state.players.length) return go(next, { name: 'world' })
  return go(next, { name: 'sack', choice: nextHero(choice, -1, taken), chosen: taken })
}

/** Gracz patrzy już gdzie indziej, więc to, co dotyczyło poprzedniego przejścia, znika. */
function turnTo(state: GameState, dir: Dir): GameState {
  const stale = state.notice && ['rubble', 'mapEnd', 'noMoves', 'portalAsleep', 'confirmEnd'].includes(state.notice.code)
  return { ...patchPlayer(state, { dir }), notice: stale ? null : state.notice }
}

/** Gracz przekracza próg po stronie `dir`: idzie dalej, odkrywa płytkę albo wchodzi w teleport. */
function crossThreshold(before: GameState, dir: Dir): GameState {
  const state = patchPlayer(before, { dir })
  const { cell } = currentPlayer(state)
  if (currentTile(state).portal === dir) return enterPortal(state)
  const passage = passageAt(state.tiles, cell, dir)
  const breach = breachesOf(state).includes(dir)
  if (passage === 'wall' && !breach) return before
  if (passage === 'rubble' && !breach) return notify(state, tileAt(state.tiles, neighbour(cell, dir)) ? 'rubble' : 'mapEnd')
  if (state.movesLeft === 0) return notify(state, 'noMoves')

  const target = neighbour(cell, dir)
  if (passage === 'open' || breach) {
    return go({ ...state, movesLeft: state.movesLeft - 1 }, { name: 'walk', from: cell, to: target, dir, placed: false, breach })
  }

  return drawCards(state, target, dir, false)
}

/** Ciemność: los wybiera płytkę, a gracz ją obraca. Szamanka widzi dwie i bierze jedną. Odwrotu już nie ma. */
function drawCards(state: GameState, target: Cell, dir: Dir, scout: boolean): GameState {
  const count = currentPlayer(state).hero === 'szamanka' ? FORESEEN_TILES : 1
  const drawn = drawTiles(state.tiles, target, dir, count, state.rng)
  return go({ ...state, rng: drawn.rng }, { name: 'choose', target, dir, cards: drawn.value, card: 0, turn: 0, ...(scout && { scout }) })
}

/** Teleport otwiera mapę z pozostałymi teleportami, o ile są jakieś. */
function enterPortal(state: GameState): GameState {
  const { cell } = currentPlayer(state)
  const options = portalsOf(state.tiles).filter((tile) => !sameCell(tile, cell)).map(({ x, y }) => ({ x, y }))
  if (options.length === 0) return notify(state, 'portalAsleep')
  if (state.movesLeft === 0) return notify(state, 'noMoves')
  return go(state, { name: 'portal', options, choice: 0 })
}

/** Płytka tak, jak będzie wyglądać po położeniu; światła i wiatru gracz jeszcze nie zna. */
export function plannedTile({ target, cards, card, turn }: Extract<Phase, { name: 'choose' }>, { lighting }: World): Tile {
  const { spec, options } = cards[card]
  const spring = spec.wonder === 'spring'
  const calm = spec.kind === 'corridor' || spec.wonder !== null
  return {
    ...target,
    ...options[turn],
    kind: spec.kind,
    healing: spring,
    lit: spring && LIGHTS[lighting].spring,
    windy: false,
    visited: calm,
    monster: null,
    chest: null,
    items: [],
  }
}

function placeTile(state: GameState): GameState {
  if (state.phase.name !== 'choose') return state
  const { target, dir, scout } = state.phase
  const planned = plannedTile(state.phase, state.world)
  const torches = chance(state.rng, LIGHTS[state.world.lighting][planned.kind])
  const wind = chance(torches.rng, WIND_CHANCE)
  const lit = planned.lit || torches.value
  const tile: Tile = { ...planned, lit, windy: planned.kind === 'chamber' && !lit && !planned.healing && wind.value }
  const laid = { ...state, rng: wind.rng, tiles: { ...state.tiles, [cellKey(target)]: tile } }
  if (scout) return go({ ...laid, scouted: true }, { name: 'scout', target, dir })
  return go(
    { ...laid, movesLeft: state.movesLeft - 1 },
    { name: 'walk', from: currentPlayer(state).cell, to: target, dir, placed: true, breach: false },
  )
}

/**
 * Każdy ruch zmienia strach. W świetle spada, a w ciemności rośnie o tyle, ile
 * płytek dzieli gracza od najbliższych pochodni; kto niesie świecę, boi się dużo wolniej. W totalnym lęku ładuje się panika,
 * a z ciemności potrafi wyskoczyć zjawa.
 */
function arrive(state: GameState): GameState {
  const player = currentPlayer(state)
  const distance = distanceToLight(state.tiles, player.cell, state.glow)
  const dread = distance * (player.candle ? FEAR_CANDLE : 1)
  const fear = distance === 0 ? Math.max(0, player.fear - FEAR_RELIEF) : Math.min(FEAR_MAX, player.fear + dread)
  const panic = distance === 0 ? 0 : fear < FEAR_MAX ? player.panic : Math.min(PANIC_MAX, player.panic + PANIC_STEP)
  const moved = patchPlayer(state, { fear, panic })
  if (fear < FEAR_MAX) return enterTile(moved)
  const scare = chance(moved.rng, SCARE_CHANCE)
  if (scare.value) return warnOfScare({ ...moved, rng: scare.rng })
  const next = enterTile({ ...moved, rng: scare.rng })
  return next.phase.name === 'explore' && player.fear < FEAR_MAX ? notify(next, 'terror') : next
}

/** Wykrzyknik zaczyna migać z boku albo za plecami – nigdy tam, gdzie gracz już patrzy. */
function warnOfScare(state: GameState): GameState {
  const scare = pick(state.rng, SCARE_KINDS)
  const side = pick(scare.rng, SCARE_SIDES)
  const player = currentPlayer(state)
  const from = turnDir(player.dir, side.value)
  const ms = scareTime(player, SCARE_TIME.warning)
  return go({ ...state, rng: side.rng }, { name: 'scareWarning', scare: scare.value, from, ms })
}

/** Zjawa dosięga gracza i zabiera mu życie. */
function scareHits(state: GameState, scare: ScareKind, from: Dir, seen: boolean): GameState {
  const hp = Math.max(0, currentPlayer(state).hp - SCARE_DAMAGE)
  return go(patchPlayer(state, { hp }), { name: 'scareHit', scare, from, seen })
}

/** Wiatr gasi świecę, zanim gracz zobaczy, co jest w środku. W nowej komnacie losuje się wydarzenie. */
function enterTile(state: GameState): GameState {
  const tile = currentTile(state)
  // Bestia chowa świecę w sierści, więc wiatr jej nie dosięgnie.
  if (tile.windy && currentPlayer(state).candle && !currentPlayer(state).beast) return go(state, { name: 'gust' })
  if (tile.monster) return meet(state, 'again')
  if (tile.visited) return go(state, { name: 'explore' })
  const next = reveal(state, tile)
  const { chest, monster } = tileAt(next.tiles, tile)!
  if (monster) return meet(next, 'first')
  return go(next, chest ? { name: 'event', event: 'chest', meeting: 'first' } : { name: 'explore' })
}

/** Nowa komnata odsłania, co w niej czeka: skrzynia albo potwór z tych, które jeszcze zostały w lochu. */
function reveal(state: GameState, tile: Tile): GameState {
  if (tile.visited) return state
  // Zjawa potrafi powalić gracza na progu nowej komnaty. Potwór nie zostaje na polu z leżącym, więc tam czeka skarb.
  const guarded = othersOf(state).some((other) => other.downed && sameCell(other.cell, tile))
  const waiting = encountersLeft(state).filter(({ what }) => !guarded || what === 'chest')
  // Skrzyń już nie ma: komnata odsłoni, co kryje, dopiero przy następnym wejściu.
  if (waiting.length === 0) return state
  const drawn = pickWeighted(state.rng, waiting, ({ left }) => left)
  const { what } = drawn.value
  const next = { ...state, rng: drawn.rng, met: { ...state.met, [what]: (state.met[what] ?? 0) + 1 } }
  return patchTile(next, { visited: true, ...(what === 'chest' ? { chest: 'closed' } : { monster: { kind: what, hp: MONSTERS[what].hp } }) }, tile)
}

/** Gracz staje oko w oko z potworem. Walkę zawsze zaczyna potwór. */
const meet = (state: GameState, meeting: Extract<Phase, { name: 'event' }>['meeting']): GameState =>
  go(state, { name: 'event', event: 'monster', meeting, ...(MONSTERS[currentTile(state).monster!.kind].boss && { boss: true }) })

/** Zaczyna się sekwencja uników; jej długość zależy od przeciwnika. */
function attackBy(state: GameState, by: Attacker): GameState {
  const [least, most] = (isScare(by) ? SCARE : MONSTERS[by]).attacks
  const total = randomInt(state.rng, least, most)
  return nextAttack({ ...state, rng: total.rng }, by, 1, total.value)
}

/** Losuje, ile i które klawisze trzeba wcisnąć naraz. Dwa razy z rzędu nigdy nie są to te same. */
function nextAttack(state: GameState, by: Attacker, attack: number, total: number, previous: readonly string[] = [], rapid = false): GameState {
  const { chords } = isScare(by) || rapid ? SCARE : MONSTERS[by]
  const size = pickWeighted(state.rng, [1, 2, 3], (count) => chords[count - 1])
  const repeats = size.value === previous.length
  let { rng } = size
  let keys: string[] = []
  while (keys.length < size.value) {
    // Wystarczy, że inny będzie jeden: ten pierwszy wylosowany.
    const free = DODGE_KEYS.filter((key) => !keys.includes(key) && !(repeats && keys.length === 0 && previous.includes(key)))
    const key = pick(rng, free)
    rng = key.rng
    keys = [...keys, key.value]
  }
  keys.sort((a, b) => keyOrder(a) - keyOrder(b))
  return go({ ...state, rng }, { name: 'dodge', by, attack, total, keys, held: [], ...(rapid ? { ms: RAPID.ms, rapid } : { ms: dodgeTime(currentPlayer(state), by) }) })
}

const keyOrder = (key: string): number => DODGE_KEYS.findIndex((name) => name === key)

/** Wciśnięty klawisz: zły kończy unik porażką, a dobry liczy się, dopóki gracz go trzyma. */
function pressDodge(state: GameState, key: string): GameState {
  const { phase } = state
  if (phase.name !== 'dodge' || phase.held.includes(key)) return state
  const { by, attack, total, keys, rapid } = phase
  const end = (outcome: DodgeOutcome) => go(state, { name: 'dodgeResult', by, attack, total, keys, outcome, ...(rapid && { rapid }) })
  if (!keys.includes(key)) return end('wrongKey')
  const held = [...phase.held, key]
  return held.length === keys.length ? end('dodged') : { ...state, phase: { ...phase, held } }
}

function rollPlayerDice(state: GameState): GameState {
  const roll = pick(state.rng, PLAYER_DIE)
  const die = extraDieOf(currentPlayer(state))
  if (!die) return go({ ...state, rng: roll.rng }, { name: 'playerRolling', face: roll.value, extra: null })
  const extra = pick(roll.rng, die)
  return go({ ...state, rng: extra.rng }, { name: 'playerRolling', face: roll.value, extra: extra.value })
}

/** Potwór rzuca swoją kostką; oślepiony przez Szamankę na pewno spudłuje i dopiero wtedy odzyskuje wzrok. */
function rollFoeDie(state: GameState): GameState {
  if (state.blinded) return go({ ...state, blinded: false }, { name: 'foeRolling', face: 0, blind: true })
  const roll = pick(state.rng, MONSTERS[currentTile(state).monster!.kind].die)
  return go({ ...state, rng: roll.rng }, { name: 'foeRolling', face: roll.value })
}

/** Strzał w nogę: kula wchodzi na końcu celowania. */
function shoot(state: GameState, second: boolean): GameState {
  const monster = currentTile(state).monster!
  return go(patchTile(state, { monster: { ...monster, hp: Math.max(0, monster.hp - SHOT_DAMAGE) } }), { name: 'shot', second })
}

/** Potwór nie ma już życia, ale jeszcze stoi: gracz może go wykończyć, po jednym klawiszu na cios. */
function beginFinish(state: GameState): GameState {
  const { kind } = currentTile(state).monster!
  const { blows, ms } = FINISHERS[kind]
  let { rng } = state
  const keys: string[] = []
  while (keys.length < blows) {
    const key = pick(rng, DODGE_KEYS.filter((name) => name !== keys.at(-1)))
    rng = key.rng
    keys.push(key.value)
  }
  return go({ ...state, rng, blinded: false }, { name: 'finish', kind, keys, step: 0, lead: FINISH.stun, ms })
}

/** Klawisz trafiony w polu to cios, a zły, za wczesny albo spóźniony kończy zabawę: potwór po prostu pada. */
function pressFinish(state: GameState, key: string, overlap: number): GameState {
  const { phase } = state
  if (phase.name !== 'finish') return state
  const { kind, keys, step } = phase
  return key === keys[step] && overlap >= FINISH.overlap ? go(state, { name: 'blow', kind, keys, step }) : slay(state)
}

/** Potwór bez życia pada i zostawia łup; po całej wykończeniówce (`torn`) nie zostaje z niego nic więcej. */
function slay(state: GameState, torn = false): GameState {
  const { monster, items } = currentTile(state)
  const { kind } = monster!
  const { hero, beast, kills } = currentPlayer(state)
  // Ofiary bestii się nie liczą: rachunek zaczyna się, gdy Łowca znów jest człowiekiem.
  const counted = hero === 'lowca' && !beast ? patchPlayer(state, { kills: kills + 1 }) : state
  const { drop } = MONSTERS[kind]
  return go(patchTile({ ...counted, spent: [], nailed: false, blinded: false }, { monster: null, items: drop ? [...items, drop] : items }), { name: 'foeDead', kind, ...(torn && { torn }) })
}

/**
 * Celny cios albo zaklęcie ogłusza potwora. Czekamy tylko na gracza, który ma jeszcze czym to
 * wykorzystać. Czarnej damie każde udane zaklęcie daje więcej czasu na kolejne.
 */
function stun(state: GameState): GameState {
  if (readySpells(state).length === 0) return rollFoeDie(state)
  return go(state, { name: 'stunned', ms: STUN_TIME + state.spent.length * SPELL_TIME_BONUS, spell: null, slot: -1, score: null, lifted: false })
}

/** Gracz rozwija pergamin z plecaka. Czas ogłuszenia biegnie dalej, więc to wciąż ten sam etap. */
function unrollSpell(state: GameState, slot: number): GameState {
  const spell = currentPlayer(state).items[slot]
  if (state.phase.name !== 'stunned' || state.phase.spell || !isSpell(spell) || state.spent.includes(slot)) return state
  return { ...state, phase: { ...state.phase, spell, slot, score: null, lifted: false } }
}

/** Poza walką zaklęcie kosztuje ruch, ale dopiero wtedy, gdy znak się uda. */
function beginRitual(state: GameState, slot: number): GameState {
  const { items, cell } = currentPlayer(state)
  const spell = items[slot]
  if (!SPELLS[spell].anywhere) return notify(state, 'spellNeedsFoe')
  if (state.movesLeft === 0) return notify(state, 'noMoves')
  if (spell === 'death' && victimsOf(state).length === 0) return notify(state, 'noVictim')
  if (spell === 'healing' && tileAt(state.tiles, cell)!.healing) return notify(state, 'alreadyHealing')
  return go(state, { name: 'ritual', spell, slot, score: null, lifted: false })
}

/** Dość dokładny znak zużywa zaklęcie; Czarnej damie zwój, którym rani potwora, wraca po walce. Nieudany można poprawiać, dopóki potwór jest ogłuszony. */
function drawSpell(state: GameState, stroke: readonly Point[]): GameState {
  const { phase } = state
  if ((phase.name !== 'stunned' && phase.name !== 'ritual') || !phase.spell) return state
  const { spell, slot } = phase
  const { score, lifted } = judge(spell, stroke)
  if (lifted || score < SPELL_ACCURACY) return { ...state, phase: { ...phase, score, lifted } }
  const player = currentPlayer(state)
  const fighting = phase.name === 'stunned'
  const endures = isGhost(player) && fighting && SPELLS[spell].damage > 0
  const cast = endures ? { ...state, spent: [...state.spent, slot] } : patchPlayer(state, { items: player.items.toSpliced(slot, 1) })
  return go(fighting ? cast : { ...cast, movesLeft: state.movesLeft - 1 }, { name: fighting ? 'spellCast' : 'ritualCast', spell })
}

/** Kogo może dosięgnąć czar śmierci: każdego innego gracza, który stoi na nogach. */
export const victimsOf = (state: GameState): PlayerIndex[] => otherIndexes(state).filter((index) => !state.players[index].downed)

/** Czar śmierci sam wybiera ofiarę: losowo, ale im bliżej ktoś jest, tym większą ma na to szansę. */
function curseSomeone(state: GameState): GameState {
  const { cell } = currentPlayer(state)
  const victim = pickWeighted(state.rng, victimsOf(state), (index) => 1 / (1 + stepsBetween(state.tiles, cell, state.players[index].cell)))
  const player = state.players[victim.value]
  const hp = Math.max(0, player.hp - CURSE.strike)
  const struck = patchPlayer({ ...state, rng: victim.rng }, hp > 0 ? { hp, cursed: true } : { hp, ...faintOf(player) }, victim.value)
  return go(struck, { name: 'curseStrike', victim: victim.value })
}

/** Ile trwa sam lot nietoperza: przy dalekiej drodze leci szybciej, żeby nikt nie czekał za długo. */
export const flightTime = (path: readonly Cell[]): number => (path.length < 2 ? 0 : Math.min(DURATION.batLongest, DURATION.batStep * (path.length - 0.3)))

/** Zwój ozdrowienia: gracz odlatuje jako nietoperz, choćby prosto spod łap potwora. */
function takeOff(state: GameState): GameState {
  const { cell, dir } = currentPlayer(state)
  return go({ ...patchPlayer(state, soberOf(state)), spent: [], nailed: false, blinded: false }, { name: 'batFlight', path: pathToHealing(state.tiles, cell, dir) })
}

function retreat(state: GameState): GameState {
  const { cell, dir } = currentPlayer(state)
  const path = pathToSafety(state.tiles, cell, turnDir(dir, 2))
  return retreatStep({ ...state, spent: [], nailed: false, blinded: false }, path, 0)
}

/** W którą stronę jest sąsiednie pole. */
const dirBetween = (from: Cell, to: Cell): Dir => DIRS.find((dir) => sameCell(neighbour(from, dir), to))!

function retreatStep(state: GameState, path: readonly Cell[], step: number): GameState {
  if (step >= path.length - 1) return collapse(state)
  const dir = dirBetween(path[step], path[step + 1])
  return go(patchPlayer(state, { dir }), { name: 'retreat', path, step, dir })
}

/** Omdlenie zabiera też strach, panikę i udrękę: inaczej klątwa powalałaby gracza bez końca. Kmicic ma jeszcze siły, żeby się czołgać. */
const faintOf = ({ hero, beast, hangover }: Player): Partial<Player> => ({ downed: true, crawl: hero === 'kmicic' ? CRAWL_STEPS : 0, fear: 0, panic: 0, cursed: false, beast: false, hangover: beast ? HANGOVER : hangover })

/** Gracz traci przytomność. */
const collapse = (state: GameState): GameState =>
  // Pokonana bestia najpierw wraca do ludzkiej postaci i dopiero w niej pada.
  currentPlayer(state).beast ? calmDown(state, false) : go(patchPlayer(state, faintOf(currentPlayer(state))), { name: 'fall' })

/** Powalony Kmicic czołga się po odkrytych polach, także pod potworami, ale musi spod nich wyjść. */
function crawlForward(state: GameState, resting: boolean): GameState {
  const { hero, cell, dir, crawl } = currentPlayer(state)
  if (hero !== 'kmicic') return state
  if (crawl === 0) return notify(state, 'crawlSpent')
  if (passageAt(state.tiles, cell, dir) !== 'open') return notify(state, 'crawlBlocked')
  const to = neighbour(cell, dir)
  if (!canCrawlOut(state.tiles, to, crawl - 1)) return notify(state, 'crawlUnder')
  return go(patchPlayer(state, { crawl: crawl - 1 }), { name: 'crawl', from: cell, to, dir, resting })
}

/** Otwiera wybór rzeczy do wyrzucenia. Nie kosztuje to ruchu. */
const openPack = (state: GameState): GameState => (belongingsOf(currentPlayer(state)).length > 0 ? go(state, { name: 'drop' }) : notify(state, 'nothingToDrop'))

/** Rzecz ląduje na ziemi i może ją podnieść każdy. */
function dropItem(state: GameState, index: number): GameState {
  const player = currentPlayer(state)
  const item = belongingsOf(player)[index]
  if (!item) return state
  const dropped = patchTile(patchPlayer(state, without(player, index)), { items: [...currentTile(state).items, item] })
  return notify(go(dropped, { name: 'explore' }), 'dropped')
}

/** Papug zagląda w ciemność, na którą patrzy: raz na turę i bez straty ruchu. */
function scout(state: GameState): GameState {
  const { hero, cell, dir } = currentPlayer(state)
  if (hero !== 'papug') return state
  if (state.scouted) return notify(state, 'scoutSpent')
  if (passageAt(state.tiles, cell, dir) !== 'dark') return notify(state, 'scoutWhere')
  return drawCards(state, neighbour(cell, dir), dir, true)
}

/** Ile trwa sam lot Papuga, bez startu. */
export const glideTime = (path: readonly Cell[]): number => Math.min(DURATION.glideLongest, DURATION.glideStep * (path.length - 1))

/** Papug wybiera, na czyje ramię poleci. Lot zajmuje całą turę. */
function openRoost(state: GameState): GameState {
  const player = currentPlayer(state)
  if (player.hero !== 'papug') return state
  const options = otherIndexes(state)
  if (options.length === 0) return notify(state, 'flyAlone')
  return state.movesLeft < movesOf(player) ? notify(state, 'flyTired') : go(state, { name: 'roost', options, choice: 0 })
}

/** Papug ląduje na ramieniu i oddaje trochę życia; kto leżał bez sił, wstanie w swojej następnej turze. */
function perchOn(state: GameState, host: PlayerIndex, path: readonly Cell[]): GameState {
  const { hp, cell } = state.players[host]
  const healed = patchPlayer(state, { hp: Math.min(PLAYER_MAX_HP, hp + PERCH_HEAL) }, host)
  const dir = path.length > 1 ? dirBetween(path[path.length - 2], path[path.length - 1]) : currentPlayer(state).dir
  return go(patchPlayer(healed, { cell, dir, heading: dir }), { name: 'perch', host })
}

/** Łowca wbija gwóźdź i cofa czas; na wylot przebita dłoń od razu słabnie. */
function driveNail(state: GameState): GameState {
  const nail = nailOf(state)
  if (state.phase.name !== 'fate' || !nail) return state
  const { wounds } = currentPlayer(state)
  const hurt = nail.through ? patchPlayer(state, { wounds: wounds + 1 }) : state
  return go({ ...hurt, nailed: true }, { name: 'nail', face: state.phase.face, ...nail })
}

/** Klawisz bestii: przemiana, a kto już się zmienił, wybiera ofiarę. */
function callBeast(state: GameState): GameState {
  const { hero, beast, kills, hangover } = currentPlayer(state)
  if (hero !== 'lowca') return state
  if (beast) return state.phase.name === 'explore' ? openHunt(state) : state
  if (!isHungry(state)) return notify(state, hangover > 0 ? 'hungover' : othersOf(state).some(isSpared) ? 'spared' : 'notHungry')
  // Zapach rannego budzi bestię sam z siebie, więc licznika wtedy nie zużywa.
  return go(patchPlayer(state, { beast: true, kills: othersOf(state).some(isPrey) ? kills : 0 }), { name: 'morph', into: 'beast', fighting: state.phase.name === 'playerRoll', loot: false })
}

function openHunt(state: GameState): GameState {
  const options = preyOf(state)
  if (options.length === 0) return notify(state, othersOf(state).some(isSpared) ? 'spared' : 'noPrey')
  return state.movesLeft === 0 ? notify(state, 'noMoves') : go(state, { name: 'hunt', options, choice: 0 })
}

/** Krok po pasie krwi; na jego końcu bestia dopada ofiarę. */
function pounceStep(state: GameState, { path, victim }: Prey, step: number): GameState {
  if (step < path.length - 1) {
    const dir = dirBetween(path[step], path[step + 1])
    return go(patchPlayer(state, { dir }), { name: 'pounce', path, victim, step, dir })
  }
  if (victim === null) return meet(state, 'hunt')
  return go(patchPlayer(state, { hp: 0, ...faintOf(state.players[victim]), mauled: true }, victim), { name: 'maul', victim })
}

/** Bestia zabiera ofierze jedną rzecz i się uspokaja. Czego nie uniesie, to zostaje na ziemi. */
function plunder(state: GameState, victim: PlayerIndex, index: number): GameState {
  const item = belongingsOf(state.players[victim])[index]
  if (!item) return calmDown(state, false)
  const robbed = patchPlayer(state, without(state.players[victim], index), victim)
  const hunter = currentPlayer(robbed)
  const taken = hasRoomFor(hunter, item) ? patchPlayer(robbed, withItem(hunter, item)) : patchTile(robbed, { items: [...currentTile(robbed).items, item] })
  return calmDown(taken, true)
}

/**
 * Bestia znika i zostawia kaca: do końca tej tury i przez HANGOVER następnych nie wróci. Kto walczył w turze
 * potworów, ma swoją następną turę dopiero przed sobą.
 */
const soberOf = (state: GameState): Partial<Player> => (currentPlayer(state).beast ? { beast: false, hangover: state.prowling ? HANGOVER : HANGOVER + 1 } : {})

const calmDown = (state: GameState, loot: boolean): GameState => go(patchPlayer(state, soberOf(state)), { name: 'morph', into: 'human', fighting: false, loot })

function openChest(state: GameState): GameState {
  return currentPlayer(state).hasKey ? go(patchPlayer(state, { hasKey: false }), { name: 'unlock' }) : notify(state, 'needKey')
}

function interact(state: GameState): GameState {
  const interaction = interactionOf(state)
  switch (interaction?.name) {
    case 'take':
      return go(state, { name: 'pickup', item: interaction.item, slot: currentPlayer(state).weapons.length, dropped: null })
    case 'unlock':
    case 'locked':
      return openChest(state)
    case 'relight':
    case 'heal':
      return go(state, { name: interaction.name })
    case 'swap':
      // Kto ma jedno miejsce na broń, nie ma z czego wybierać.
      return currentPlayer(state).weapons.length > 1 ? go(state, { name: 'swap', item: interaction.item }) : swapWeapon(state, interaction.item, 0)
    case 'full':
      return notify(state, 'inventoryFull')
    case 'noGrip':
      return notify(state, 'noGrip')
    default:
      return state
  }
}

/** Broń z wybranego miejsca ląduje na ziemi, a ręka sięga po nową. */
function swapWeapon(state: GameState, item: WeaponKind, slot: number): GameState {
  const { weapons } = currentPlayer(state)
  const dropped = weapons[slot]
  if (!dropped) return state
  const thrown = patchPlayer(patchTile(state, { items: [...currentTile(state).items, dropped] }), {
    weapons: weapons.toSpliced(slot, 1),
  })
  return go(thrown, { name: 'pickup', item, slot, dropped })
}

/** Podniesiony przedmiot trafia na swoje miejsce: broń do broni, zaklęcie do zaklęć, a klucz osobno. */
function stow(state: GameState, item: ItemKind, slot: number): GameState {
  const { items } = currentTile(state)
  const player = currentPlayer(state)
  const cleared = patchTile(state, { items: items.toSpliced(items.indexOf(item), 1) })
  if (!isWeapon(item)) return notify(go(patchPlayer(cleared, withItem(player, item)), { name: 'explore' }), isSpell(item) ? 'pickedSpell' : 'pickedKey')
  const armed = { ...player, weapons: player.weapons.toSpliced(slot, 0, item) }
  const fencing = isFencing(armed)
  // Druga szabla zajmuje rękę, w której była świeca.
  const stowed = go(patchPlayer(cleared, { weapons: armed.weapons, candle: player.candle && !fencing }), { name: 'explore' })
  return notify(stowed, fencing && item === 'sword' ? 'fencing' : 'pickedWeapon')
}

/** Gracze mają tury po kolei, a po ostatnim przychodzą potwory. Światło Szamanki gaśnie. */
function endTurn(state: GameState): GameState {
  const player = currentPlayer(state)
  const sober = patchPlayer(state, { hangover: Math.max(0, player.hangover - 1) })
  const dark = player.hero === 'szamanka' ? { ...sober, glow: null } : sober
  const next = state.current + 1
  return next < state.players.length ? beginTurn(dark, next as PlayerIndex) : prowl(dark)
}

/** Zaczyna się tura gracza. Kto w poprzedniej odzyskał siły na ziemi, teraz wstaje, a leżący Kmicic znów może się czołgać. */
function beginTurn(state: GameState, current: PlayerIndex): GameState {
  const { downed, hp, hero } = state.players[current]
  const tiles = drinkBlood(state.tiles)
  const next = { ...state, tiles, current, movesLeft: HERO_RULES[hero].moves, prowling: false, scouted: false }
  const lying = downed && hp === 0
  return callTo(state, go(patchPlayer(next, { downed: lying, crawl: lying && hero === 'kmicic' ? CRAWL_STEPS : 0 }), downed && !lying ? { name: 'rise' } : { name: 'turnIntro', ...(tiles !== state.tiles && { drank: true }) }))
}

/** Zanim ruszy następny gracz, ranny boss chłepcze krew z ziemi i odzyskuje trochę życia. */
function drinkBlood(tiles: Tiles): Tiles {
  let next = tiles
  for (const [key, tile] of Object.entries(tiles)) {
    const { monster } = tile
    if (!monster) continue
    const { hp, drinks = 0 } = MONSTERS[monster.kind]
    const healed = Math.min(hp, monster.hp + drinks)
    if (healed > monster.hp) next = { ...next, [key]: { ...tile, monster: { ...monster, hp: healed } } }
  }
  return next
}

/** Gdy przychodzi pora na inną osobę przy tym samym komputerze, gra najpierw czeka, aż ta usiądzie: potwór nie da jej na to czasu. */
const callTo = (before: GameState, next: GameState): GameState =>
  isHotseat(next) && next.current !== before.current ? go(next, { name: 'handover', then: next.phase }) : next

/** Tura potworów: każdy wybiera drogę, wiedząc już, gdzie stanęły te przed nim. Idą wszystkie naraz, a statyczne zostają na miejscu. */
function prowl(state: GameState): GameState {
  const placesOf = (downed: boolean) => new Set(state.players.filter((player) => player.downed === downed).map(({ cell }) => cellKey(cell)))
  const standing = placesOf(false)
  const lying = placesOf(true)
  const { prowling } = state.world
  let { rng } = state
  // Zbity z tropu przez Papuga przestoi tę jedną turę.
  let tiles = Object.fromEntries(Object.entries(state.tiles).map(([key, tile]) => [key, tile.monster?.dazed ? { ...tile, monster: { kind: tile.monster.kind, hp: tile.monster.hp } } : tile]))
  const sober = tiles
  const moves: Prowl[] = []
  for (const { x, y, monster } of Object.values(state.tiles)) {
    if (!monster || monster.dazed || prowling === 'still') continue
    const most = PROWL_STEPS[prowling] * (MONSTERS[monster.kind].pace ?? 1)
    if (prowling === 'bloodthirsty') {
      const path = huntPath(tiles, { x, y }, most, standing, lying)
      if (!path) continue
      moves.push({ monster, path })
      tiles = moveMonster(tiles, { monster, path })
      continue
    }
    const wish = randomInt(rng, 1, most)
    rng = wish.rng
    const paths = prowlPaths(tiles, { x, y }, wish.value, standing, lying)
    if (paths.length === 0) continue
    // Idzie tak daleko, jak chciał i mógł, chyba że po drodze trafi na gracza.
    const far = Math.max(...paths.map((path) => path.length))
    const path = pick(rng, paths.filter((way) => way.length === far || standing.has(cellKey(way[way.length - 1]))))
    rng = path.rng
    moves.push({ monster, path: path.value })
    tiles = moveMonster(tiles, { monster, path: path.value })
  }
  const next = { ...state, tiles: sober, rng, prowling: true }
  return moves.length > 0 ? go(next, { name: 'prowl', moves }) : ambush(next)
}

function moveMonster(tiles: GameState['tiles'], { monster, path }: Prowl): GameState['tiles'] {
  const from = cellKey(path[0])
  const to = cellKey(path[path.length - 1])
  return { ...tiles, [from]: { ...tiles[from], monster: null }, [to]: { ...tiles[to], monster } }
}

/** Potwór atakuje stojącego gracza, na którego pole wszedł. Gdy nikt nie jest zaatakowany, tura potworów się kończy. */
function ambush(state: GameState): GameState {
  const caught = indexesOf(state).filter((index) => {
    const { cell, downed } = state.players[index]
    return !downed && tileAt(state.tiles, cell)!.monster
  })
  if (caught.length === 0) return beginTurn(state, 0)
  const victim = pick(state.rng, caught)
  return callTo(state, meet({ ...state, rng: victim.rng, current: victim.value }, 'ambush'))
}

/** Etap dobiegł końca sam z siebie (minął jego czas). */
function finishPhase(state: GameState): GameState {
  const { phase } = state
  switch (phase.name) {
    case 'plunge':
      return go(state, { name: 'sack', choice: state.players[HUMAN].hero, chosen: [] })
    case 'sack':
      return beginChoice(state, phase.choice, phase.chosen)
    case 'heroes': {
      // Bot przegląda postacie, aż trafi na tę, którą sobie upatrzył.
      const { choice, chosen, plan } = phase
      if (choice === plan) return go(state, { name: 'possess', choice, chosen })
      return go(state, { ...phase, choice: nextHero(choice, -1, chosen) })
    }
    case 'possess':
      return endChoice(state, phase.choice, phase.chosen)
    case 'rouse':
      return go(state, { name: 'wake' })
    case 'rise':
    case 'wake':
      return go(state, { name: 'turnIntro', awake: true })
    case 'turnIntro': {
      const player = currentPlayer(state)
      if (!player.downed) {
        if (!player.cursed) {
          const ready = go(state, { name: 'explore' })
          return phase.drank ? notify(ready, 'bossDrank') : ready
        }
        return go(patchPlayer(state, { hp: Math.max(0, player.hp - CURSE.bite) }), { name: 'curseBite' })
      }
      // Czar śmierci mógł powalić Kmicica przy samym źródle.
      if (player.crawl > 0 && currentTile(state).healing) return go(state, { name: 'heal', rising: true })
      return go({ ...patchPlayer(state, { hp: player.hp + 1 }), movesLeft: 0 }, { name: 'rest' })
    }
    case 'walk':
      return arrive(patchPlayer(state, { cell: phase.to, heading: phase.dir }))
    case 'event':
      return phase.event === 'chest' ? go(state, { name: 'explore' }) : attackBy(state, currentTile(state).monster!.kind)
    case 'dodge': {
      const { by, attack, total, keys, rapid } = phase
      return go(state, { name: 'dodgeResult', by, attack, total, keys, outcome: 'tooSlow', ...(rapid && { rapid }) })
    }
    case 'dodgeResult':
      if (phase.rapid) {
        if (phase.outcome !== 'dodged') return go(state, { name: 'playerRoll' })
        return phase.attack < phase.total ? nextAttack(state, phase.by, phase.attack + 1, phase.total, phase.keys, true) : go(state, { name: 'aim', second: true })
      }
      if (phase.outcome !== 'dodged') {
        return isScare(phase.by) ? scareHits(state, phase.by, currentPlayer(state).dir, true) : rollFoeDie(state)
      }
      if (phase.attack < phase.total) return nextAttack(state, phase.by, phase.attack + 1, phase.total, phase.keys)
      if (isScare(phase.by)) return go(state, { name: 'scareGone', scare: phase.by })
      // Cała sekwencja bez błędu: Szamanka oślepia potwora światłem, a Papug strzela mu w nogę.
      if (currentPlayer(state).hero === 'szamanka') return go(state, { name: 'glow', fighting: true })
      return go(state, currentPlayer(state).hero === 'papug' ? { name: 'aim', second: false } : { name: 'playerRoll' })
    case 'aim':
      return shoot(state, phase.second)
    case 'shot': {
      const { kind, hp } = currentTile(state).monster!
      if (hp === 0) return beginFinish(state)
      return phase.second ? go(state, { name: 'playerRoll' }) : nextAttack(state, kind, 1, RAPID.attacks, [], true)
    }
    case 'playerRolling':
      if (nailOf(state)) return go(state, { name: 'fate', face: phase.face })
      return go(state, { ...phase, name: 'playerStrike' })
    case 'nail':
      return rollPlayerDice(state)
    case 'morph': {
      if (phase.fighting) return go(state, { name: 'playerRoll' })
      if (currentPlayer(state).hp === 0) return collapse(state)
      if (state.prowling) return ambush(state)
      if (currentTile(state).monster) return meet(state, 'again')
      const calm = go(state, { name: 'explore' })
      return phase.into === 'beast' ? openHunt(calm) : notify(calm, phase.loot ? 'looted' : 'calmed')
    }
    case 'pounce':
      return pounceStep(patchPlayer(state, { cell: phase.path[phase.step + 1], heading: phase.dir }), phase, phase.step + 1)
    case 'maul':
      return belongingsOf(state.players[phase.victim]).length > 1 ? go(state, { name: 'loot', victim: phase.victim }) : plunder(state, phase.victim, 0)
    case 'playerStrike': {
      const monster = currentTile(state).monster!
      const hp = Math.max(0, monster.hp - damageOf(currentPlayer(state), phase))
      return go(patchTile(state, { monster: { ...monster, hp } }), { ...phase, name: 'playerHit' })
    }
    case 'playerHit': {
      if (currentTile(state).monster!.hp === 0) return beginFinish(state)
      return damageOf(currentPlayer(state), phase) > 0 ? stun(state) : rollFoeDie(state)
    }
    case 'finish':
      return slay(state)
    case 'blow': {
      const { kind, keys, step } = phase
      if (step === keys.length - 1) return go(state, { name: 'gore', kind })
      return go(state, { name: 'finish', kind, keys, step: step + 1, lead: FINISH.gap, ms: FINISHERS[kind].ms - FINISH.faster * (step + 1) })
    }
    case 'gore':
      return slay(state, true)
    case 'stunned':
      return rollFoeDie(state)
    case 'spellCast': {
      if (phase.spell === 'healing') return takeOff({ ...state, movesLeft: Math.max(0, state.movesLeft - 1) })
      const monster = currentTile(state).monster!
      const hp = Math.max(0, monster.hp - SPELLS[phase.spell].damage)
      return go(patchTile(state, { monster: { ...monster, hp } }), { name: 'spellHit', spell: phase.spell })
    }
    case 'spellHit':
      if (currentTile(state).monster!.hp === 0) return beginFinish(state)
      // Zwoje Czarnej damy się nie kończą, więc od razu może sięgnąć po następny.
      return isGhost(currentPlayer(state)) ? stun(state) : rollFoeDie(state)
    case 'ritualCast':
      return phase.spell === 'healing' ? takeOff(state) : curseSomeone(state)
    case 'curseStrike':
      return notify(go(state, { name: 'explore' }), state.players[phase.victim].downed ? 'victimDown' : 'curseLaid')
    case 'curseBite':
      return currentPlayer(state).hp > 0 ? notify(go(state, { name: 'explore' }), 'cursed') : collapse({ ...state, movesLeft: 0 })
    case 'batFlight': {
      const [before, cell] = phase.path.slice(-2)
      const healthy = { hp: PLAYER_MAX_HP, fear: 0, panic: 0, cursed: false, mauled: false, wounds: 0 }
      if (!cell) return go(patchPlayer(state, healthy), { name: 'batLand' })
      const dir = dirBetween(before, cell)
      return go(patchPlayer(state, { ...healthy, cell, dir, heading: dir }), { name: 'batLand' })
    }
    case 'batLand':
      if (state.prowling) return ambush(state)
      // Żądny krwi potwór mógł zająć źródło.
      if (currentTile(state).monster) return meet(state, 'again')
      return notify(go(state, { name: 'explore' }), 'batHealed')
    case 'foeRolling':
      return go(state, { ...phase, name: 'foeStrike' })
    case 'foeStrike': {
      const hp = Math.max(0, currentPlayer(state).hp - phase.face)
      return go(patchPlayer(state, { hp }), { ...phase, name: 'foeHit' })
    }
    case 'foeHit':
      return currentPlayer(state).hp > 0 ? go(state, { name: 'playerRoll' }) : retreat({ ...state, movesLeft: 0 })
    case 'retreat':
      return retreatStep(patchPlayer(state, { cell: phase.path[phase.step + 1], heading: phase.dir }), phase.path, phase.step + 1)
    case 'fall':
      if (currentPlayer(state).crawl > 0 && currentTile(state).healing) return go(state, { name: 'heal', rising: true })
      return state.prowling ? ambush(state) : go(state, { name: 'downed' })
    case 'crawl': {
      const moved = patchPlayer(state, { cell: phase.to, heading: phase.dir })
      if (currentTile(moved).healing) return go(moved, { name: 'heal', rising: true })
      return go(moved, { name: phase.resting ? 'rest' : 'downed' })
    }
    case 'glow': {
      const { cell, fear } = currentPlayer(state)
      const lit = patchPlayer({ ...state, glow: cell }, { fear: Math.max(0, fear - FEAR_RELIEF), panic: 0 })
      if (phase.fighting) return go({ ...lit, blinded: true }, { name: 'playerRoll' })
      const next = enterTile(lit)
      return next.phase.name === 'explore' ? notify(next, 'glowing') : next
    }
    case 'scout': {
      const found = reveal(state, tileAt(state.tiles, phase.target)!)
      const { monster, chest } = tileAt(found.tiles, phase.target)!
      if (!monster) return chest ? go(found, { ...phase, name: 'lure' }) : notify(go(found, { name: 'explore' }), 'scouted')
      return go(patchTile(found, { monster: { ...monster, dazed: true } }, phase.target), { ...phase, name: 'lure' })
    }
    case 'lure':
      return notify(go(state, { name: 'explore' }), tileAt(state.tiles, phase.target)!.monster ? 'lured' : 'scouted')
    case 'glide':
      return perchOn(state, phase.host, phase.path)
    case 'perch':
      if (currentTile(state).monster) return meet(state, 'again')
      return notify(go(state, { name: 'explore' }), 'perched')
    case 'pickup':
      return stow(state, phase.item, phase.slot)
    case 'unlock': {
      const opened = patchTile(state, { chest: 'open' })
      return go(patchPlayer(opened, { points: currentPlayer(state).points + 1 }), { name: 'chestOpen' })
    }
    case 'chestOpen':
      return go(patchTile(state, { chest: null }), { name: 'explore' })
    case 'scareWarning':
      return scareHits(state, phase.scare, phase.from, false)
    case 'scareLeap':
      return attackBy(state, phase.scare)
    case 'scareHit':
      if (currentPlayer(state).hp > 0) return enterTile(state)
      return currentTile(state).monster ? retreat({ ...state, movesLeft: 0 }) : collapse({ ...state, movesLeft: 0 })
    case 'scareGone': {
      if (currentPlayer(state).hero === 'szamanka') return go(state, { name: 'glow', fighting: false })
      const next = enterTile(state)
      return next.phase.name === 'explore' ? notify(next, 'scareGone') : next
    }
    case 'gust':
      return enterTile(patchPlayer(state, { candle: false }))
    case 'relight':
      return notify(go(patchPlayer(state, { candle: true }), { name: 'explore' }), 'candleLit')
    case 'heal': {
      const { downed } = currentPlayer(state)
      const healed = patchPlayer(state, { hp: PLAYER_MAX_HP, downed: false, crawl: 0, cursed: false, mauled: false, wounds: 0 })
      if (!downed) return notify(go(healed, { name: 'explore' }), 'healed')
      // Kto się doczołgał, wstaje od razu, ale ruszy się dopiero w następnej turze.
      if (state.prowling) return ambush(healed)
      if (currentTile(healed).monster) return meet({ ...healed, movesLeft: 0 }, 'again')
      return notify(go({ ...healed, movesLeft: 0 }, { name: 'explore' }), 'crawlHealed')
    }
    case 'portalIn': {
      // Po drugiej stronie gracz stoi plecami do teleportu.
      const dir = turnDir(tileAt(state.tiles, phase.to)!.portal!, 2)
      return go(patchPlayer(state, { cell: phase.to, dir, heading: dir }), { name: 'portalOut' })
    }
    case 'portalOut':
      return arrive(state)
    case 'foeDead':
      // Śmierć bossa kończy grę: pogromca bierze skarb, a potem liczymy punkty.
      if (MONSTERS[phase.kind].boss) return go(patchPlayer(state, { points: currentPlayer(state).points + TREASURE }), { name: 'trophy' })
      if (currentPlayer(state).beast) return calmDown(state, false)
      return state.prowling ? ambush(state) : go(state, { name: 'explore' })
    case 'trophy':
      return go(state, { name: 'finale' })
    case 'prowl':
      return ambush({ ...state, tiles: phase.moves.reduce(moveMonster, state.tiles) })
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
      if (action.type !== 'start') return state
      return go({ ...state, players: lineUp(action.players ?? 2), bot: action.players === undefined ? BOT_INDEX : null }, { name: 'plunge' })

    case 'finale': {
      if (action.type !== 'restart') return state
      const fresh = createGame(action.seed, state.world)
      // Numer etapu musi dalej rosnąć, bo po nim poznajemy spóźnione odliczania.
      return go({ ...fresh, phaseId: state.phaseId }, action.again ? { name: 'sack', choice: state.players[HUMAN].hero, chosen: [] } : { name: 'title' })
    }

    case 'heroes':
      if (phase.plan) return state
      switch (action.type) {
        case 'aimHero':
          return phase.chosen.includes(action.hero) ? state : { ...state, phase: { ...phase, choice: action.hero } }
        case 'pickHero':
          return go(state, { name: 'possess', choice: phase.choice, chosen: phase.chosen })
        case 'cancel': {
          // Kto wybiera jako następny, oddaje wybór poprzedniemu; pierwszy wraca na ekran tytułowy.
          const last = phase.chosen.at(-1)
          return last ? go(state, { name: 'heroes', choice: last, chosen: phase.chosen.slice(0, -1), plan: null }) : go(state, { name: 'title' })
        }
        default:
          return state
      }

    case 'world':
      switch (action.type) {
        case 'setWorld':
          return { ...state, world: action.world }
        case 'enterWorld':
          return go(state, { name: 'rouse' })
        case 'cancel': {
          // Jeszcze raz od wyboru ostatniego człowieka; bot też wybierze od nowa.
          const chosen = state.players.slice(0, state.bot ?? state.players.length).map(({ hero }) => hero)
          return go(state, { name: 'heroes', choice: chosen[chosen.length - 1], chosen: chosen.slice(0, -1), plan: null })
        }
        default:
          return state
      }

    case 'handover':
      return action.type === 'ready' ? go(state, phase.then) : state

    case 'explore':
      switch (action.type) {
        case 'face':
          return action.dir === currentPlayer(state).dir ? state : turnTo(state, action.dir)
        case 'forward':
          return crossThreshold(state, action.dir ?? currentPlayer(state).dir)
        case 'interact':
          return interact(state)
        case 'openPack':
          return openPack(state)
        case 'scout':
          return scout(state)
        case 'fly':
          return openRoost(state)
        case 'beast':
          return callBeast(state)
        case 'useItem':
          if (isSpell(currentPlayer(state).items[action.slot])) return beginRitual(state, action.slot)
          return state
        case 'useKey':
          if (!currentPlayer(state).hasKey) return state
          return currentTile(state).chest === 'closed' ? openChest(state) : notify(state, 'keyNeedsChest')
        case 'endTurn':
          // Zostały ruchy? Prosimy o potwierdzenie drugim naciśnięciem.
          if (state.movesLeft > 0 && state.notice?.code !== 'confirmEnd') return notify(state, 'confirmEnd')
          return endTurn(state)
        default:
          return state
      }

    case 'choose':
      switch (action.type) {
        case 'placeTile':
          return placeTile(state)
        case 'rotate': {
          const count = phase.cards[phase.card].options.length
          return { ...state, phase: { ...phase, turn: (phase.turn + action.step + count) % count } }
        }
        case 'switchCard':
          if (action.card === phase.card || !phase.cards[action.card]) return state
          return { ...state, phase: { ...phase, card: action.card, turn: 0 } }
        default:
          return state
      }

    case 'portal':
      switch (action.type) {
        case 'aimPortal':
          return phase.options[action.index] ? { ...state, phase: { ...phase, choice: action.index } } : state
        case 'travel':
          return go({ ...state, movesLeft: state.movesLeft - 1 }, { name: 'portalIn', to: phase.options[phase.choice] })
        case 'cancel':
          return go(state, { name: 'explore' })
        default:
          return state
      }

    case 'drop':
      if (action.type === 'dropItem') return dropItem(state, action.index)
      return action.type === 'cancel' ? go(state, { name: 'explore' }) : state

    case 'roost':
      switch (action.type) {
        case 'aimPortal':
          return phase.options[action.index] === undefined ? state : { ...state, phase: { ...phase, choice: action.index } }
        case 'travel': {
          const host = phase.options[phase.choice]
          return go({ ...state, movesLeft: 0 }, { name: 'glide', path: pathBetween(state.tiles, currentPlayer(state).cell, state.players[host].cell), host })
        }
        case 'cancel':
          return go(state, { name: 'explore' })
        default:
          return state
      }

    case 'finish':
      return action.type === 'finishKey' ? pressFinish(state, action.key, action.overlap) : state

    case 'swap':
      if (action.type === 'swapWeapon') return swapWeapon(state, phase.item, action.slot)
      return action.type === 'cancel' ? go(state, { name: 'explore' }) : state

    case 'scareWarning':
      if (action.type === 'face') return patchPlayer(state, { dir: action.dir })
      if (action.type !== 'spot') return state
      return go(patchPlayer(state, { dir: phase.from }), { name: 'scareLeap', scare: phase.scare, from: phase.from })

    case 'dodge':
      switch (action.type) {
        case 'dodgeKey':
          return pressDodge(state, action.key)
        case 'dodgeRelease':
          return phase.held.includes(action.key) ? { ...state, phase: { ...phase, held: phase.held.filter((key) => key !== action.key) } } : state
        default:
          return state
      }

    case 'hunt':
      switch (action.type) {
        case 'aimPortal':
          return phase.options[action.index] ? { ...state, phase: { ...phase, choice: action.index } } : state
        case 'travel':
          return pounceStep({ ...state, movesLeft: state.movesLeft - 1 }, phase.options[phase.choice], 0)
        case 'cancel':
          return go(state, { name: 'explore' })
        default:
          return state
      }

    case 'loot':
      return action.type === 'takeLoot' && belongingsOf(state.players[phase.victim])[action.index] ? plunder(state, phase.victim, action.index) : state

    case 'playerRoll':
      if (action.type === 'beast') return callBeast(state)
      return action.type === 'roll' ? rollPlayerDice(state) : state

    case 'fate':
      if (action.type === 'nail') return driveNail(state)
      return action.type === 'roll' ? go(state, { name: 'playerStrike', face: phase.face, extra: null }) : state

    case 'stunned':
      switch (action.type) {
        case 'interact':
          return unrollSpell(state, readySpells(state)[0])
        case 'useItem':
          return unrollSpell(state, action.slot)
        case 'drawSpell':
          return drawSpell(state, action.stroke)
        case 'cancel':
          return phase.spell ? { ...state, phase: { ...phase, spell: null, slot: -1, score: null, lifted: false } } : state
        case 'endTurn':
          // Gracz nie chce rzucać zaklęcia: potwór od razu oddaje cios.
          return rollFoeDie(state)
        default:
          return state
      }

    case 'ritual':
      if (action.type === 'drawSpell') return drawSpell(state, action.stroke)
      return action.type === 'cancel' ? go(state, { name: 'explore' }) : state

    case 'downed':
    case 'rest':
      switch (action.type) {
        case 'face':
          return currentPlayer(state).crawl > 0 ? patchPlayer(state, { dir: action.dir }) : state
        case 'forward':
          return crawlForward(state, phase.name === 'rest')
        case 'endTurn':
          // Pod potworem nie da się leżeć do rana, a `crawlForward` pilnuje, że jest jak stamtąd wyjść.
          return currentTile(state).monster ? notify(state, 'crawlStay') : endTurn(state)
        default:
          return state
      }

    default:
      return state
  }
}

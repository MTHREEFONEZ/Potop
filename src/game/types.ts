/** Kierunki świata: 0 = północ, 1 = wschód, 2 = południe, 3 = zachód. */
export type Dir = 0 | 1 | 2 | 3

export interface Cell {
  x: number
  y: number
}

export type TileKind = 'corridor' | 'chamber'
/** Kształt liczony od strony wejścia gracza: 'fork' to rozdroże (lewo i prawo). */
export type TileShape = 'straight' | 'left' | 'right' | 'cross' | 'fork'

export interface TileSpec {
  kind: TileKind
  shape: TileShape
}

export type Exits = readonly [boolean, boolean, boolean, boolean]

export type ItemKind = 'key'

export interface Tile extends Cell {
  kind: TileKind
  exits: Exits
  /** Czy na płytce płoną pochodnie. */
  lit: boolean
  /** Czy hula tu wiatr: każde wejście z zapaloną świecą kończy się jej zgaśnięciem. */
  windy: boolean
  /** Czy wydarzenie w komnacie zostało już wylosowane. */
  visited: boolean
  rat: { hp: number } | null
  /** Otwarta skrzynia zostaje tylko na czas animacji, potem znika. */
  chest: 'closed' | 'open' | null
  /** Przedmioty leżące na podłodze – może je podnieść każdy gracz. */
  items: readonly ItemKind[]
}

export type Tiles = Readonly<Record<string, Tile>>

export interface Player {
  cell: Cell
  dir: Dir
  hp: number
  items: readonly ItemKind[]
  points: number
  /** Od 0 do FEAR_MAX. Rośnie w ciemności, spada w świetle pochodni. */
  fear: number
  /** Czy świeca się pali. Zgaszoną można zapalić tylko na płytce startowej. */
  candle: boolean
  /** Leży na ziemi po utracie całego życia i odda następną turę na regenerację. */
  downed: boolean
}

export type PlayerIndex = 0 | 1

export type DodgeOutcome = 'dodged' | 'wrongKey' | 'tooSlow'

export type Phase =
  | { name: 'title' }
  | { name: 'turnIntro' }
  | { name: 'explore' }
  | { name: 'choose'; target: Cell; dir: Dir; options: readonly [TileSpec, TileSpec] }
  | { name: 'walk'; from: Cell; to: Cell; dir: Dir; placed: boolean }
  | { name: 'event'; event: 'rat' | 'chest'; again: boolean }
  | { name: 'dodge'; attack: number; total: number; key: string }
  | { name: 'dodgeResult'; attack: number; total: number; key: string; outcome: DodgeOutcome }
  | { name: 'playerRoll' }
  | { name: 'playerRolling'; face: number }
  /** Gracz tnie sztyletem; obrażenia wchodzą na końcu zamachu. */
  | { name: 'playerStrike'; face: number }
  | { name: 'playerHit'; face: number }
  | { name: 'ratRolling'; face: number }
  /** Szczur skacze na gracza. */
  | { name: 'ratStrike'; face: number }
  | { name: 'ratHit'; face: number }
  | { name: 'ratDead' }
  | { name: 'retreat'; path: readonly Cell[]; step: number; dir: Dir }
  | { name: 'fall' }
  | { name: 'downed' }
  | { name: 'rest' }
  /** Gracz podnosi przedmiot wolną ręką i chowa go do kieszeni. */
  | { name: 'pickup'; item: ItemKind }
  /** Klucz przekręca się w zamku skrzyni. */
  | { name: 'unlock' }
  | { name: 'chestOpen' }
  /** Ruch w totalnym lęku właśnie zabrał życie. */
  | { name: 'panic' }
  /** Podmuch wiatru zdmuchuje świecę. */
  | { name: 'gust' }
  /** Gracz zapala świecę w czerwonym kręgu na płytce startowej. */
  | { name: 'relight' }

export type PhaseName = Phase['name']

/** Krótkie podpowiedzi, które nie zmieniają stanu gry (np. „tu jest ściana"). */
export type NoticeCode =
  | 'wall'
  | 'rubble'
  | 'noMoves'
  | 'confirmEnd'
  | 'inventoryFull'
  | 'needKey'
  | 'keyNeedsChest'
  | 'pickedKey'
  | 'terror'
  | 'candleLit'

export interface GameState {
  rng: number
  tiles: Tiles
  players: readonly [Player, Player]
  current: PlayerIndex
  movesLeft: number
  phase: Phase
  /** Rośnie przy każdej zmianie etapu – po nim poznajemy spóźnione odliczania. */
  phaseId: number
  notice: { code: NoticeCode; id: number } | null
}

export type Action =
  | { type: 'start' }
  | { type: 'face'; dir: Dir }
  | { type: 'forward' }
  | { type: 'pickTile'; index: 0 | 1 }
  | { type: 'dodgeKey'; key: string }
  | { type: 'roll' }
  | { type: 'interact' }
  | { type: 'useItem'; slot: number }
  | { type: 'endTurn' }
  | { type: 'phaseEnd'; phaseId: number }

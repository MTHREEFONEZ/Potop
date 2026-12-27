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
  /** Czy wydarzenie w komnacie zostało już wylosowane. */
  visited: boolean
  rat: { hp: number } | null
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
  | { name: 'playerHit'; face: number }
  | { name: 'ratRolling'; face: number }
  | { name: 'ratHit'; face: number }
  | { name: 'ratDead' }
  | { name: 'retreat'; path: readonly Cell[]; step: number; dir: Dir }
  | { name: 'fall' }
  | { name: 'downed' }
  | { name: 'rest' }
  | { name: 'chestOpen' }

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

export interface GameState {
  rng: number
  tiles: Tiles
  /** Zapamiętane pary płytek: anulowanie wyboru nie losuje nowej pary. */
  offers: Readonly<Record<string, readonly [TileSpec, TileSpec]>>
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
  | { type: 'cancelPick' }
  | { type: 'dodgeKey'; key: string }
  | { type: 'roll' }
  | { type: 'interact' }
  | { type: 'useItem'; slot: number }
  | { type: 'endTurn' }
  | { type: 'phaseEnd'; phaseId: number }

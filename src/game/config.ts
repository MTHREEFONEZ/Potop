// Wszystkie liczby, którymi stroi się grę. Zmień i zapisz – Vite od razu odświeży grę.

export const MOVES_PER_TURN = 4
export const PLAYER_MAX_HP = 5
export const INVENTORY_SLOTS = 4

/** Szansa, że wylosowana płytka będzie komnatą (reszta to korytarze). */
export const CHAMBER_CHANCE = 0.45
/** Szansa, że odkryta płytka ma już zapalone pochodnie. */
export const LIT_CHANCE = 0.35
/** Wydarzenie w komnacie: szansa na szczura (reszta to skrzynia skarbów). */
export const RAT_CHANCE = 0.55

export const RAT_HP = 6
/** Szczur wyprowadza losowo od 1 do 5 ataków, których trzeba uniknąć. */
export const RAT_ATTACKS_MIN = 1
export const RAT_ATTACKS_MAX = 5
/** Kostka gracza: zadaje tyle obrażeń, ile wypadnie. */
export const PLAYER_DIE = [1, 2, 3, 4, 5, 6] as const
/** Kostka szczura: od 1 do 2 obrażeń i dwa miejsca na pudło (0). */
export const RAT_DIE = [0, 0, 1, 1, 2, 2] as const

/** Czas na wciśnięcie klawisza uniku. */
export const DODGE_TIME_MS = 2000
/** Klawisze, które mogą się pojawić przy uniku – wszystkie pod lewą ręką. */
export const DODGE_KEYS = ['Q', 'W', 'E', 'R', 'A', 'S', 'D', 'F', 'Z', 'X', 'C', 'V'] as const

/** Jak długo trwają etapy, które kończą się same (w milisekundach). */
export const DURATION = {
  turnIntro: 1700,
  walk: 620,
  walkNewTile: 1150,
  eventRat: 1700,
  eventChest: 1300,
  dodgeResult: 520,
  dodgeFailed: 1100,
  dodgeWon: 1000,
  diceRoll: 850,
  diceResult: 1150,
  ratDead: 1300,
  retreatStep: 700,
  fall: 1100,
  chestOpen: 1500,
} as const

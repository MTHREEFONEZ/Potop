import { cellKey, DIRS, neighbour, passageAt, sameCell, tileAt } from '../game/dungeon.ts'
import { currentPlayer, isCombat, isFinisher } from '../game/reducer.ts'
import type { Cell, Dir, GameState, Tile, TileKind } from '../game/types.ts'
import { CEILING, DOOR } from './geometry.ts'
import { smooth } from './camera.ts'
import { DEBUT, debutRing, isBossDebut } from './entrance.ts'
import { hash2 } from './spray.ts'
import { visionNow } from './visions.ts'

// Nawiedzony loch: ślady Zebera, zanim ktokolwiek go spotka, i to, jak biega po ścianach i suficie.
// Wszystko zależy tylko od stanu gry i zegara, więc obraz i dźwięk widzą te same zjawiska. Nic tu nie zmienia zasad.

/** Gdzie stoi Zeber; null, gdy nie ma go jeszcze na mapie. */
export function zeberTile(state: GameState): Tile | null {
  for (const tile of Object.values(state.tiles)) if (tile.monster?.kind === 'zeber') return tile
  return null
}

/** `lurks` – krąży w murach i nikt go jeszcze nie widział, `roams` – jest już na mapie, `near` – stoi obok gracza. */
export type Haunt = 'none' | 'lurks' | 'roams' | 'near'

export function hauntOf(state: GameState): Haunt {
  if (!state.world.monsters.includes('zeber')) return 'none'
  const tile = zeberTile(state)
  if (tile) {
    const { cell } = currentPlayer(state)
    return Math.abs(tile.x - cell.x) + Math.abs(tile.y - cell.y) <= 1 ? 'near' : 'roams'
  }
  return state.met.zeber ? 'none' : 'lurks'
}

// ---------- Ptaki ----------

export interface Flock {
  /** Skąd lecą: przejście płytki gracza. */
  from: Dir
  /** 0–1: przebieg przelotu. */
  t: number
  seed: number
}
/** Co tyle sekund stado może przelecieć, z taką szansą i tak długo leci. */
const FLOCK = { period: 17, odds: 0.5, length: 1.9 } as const
export const FLOCK_SIZE = 9

/** Stado wron przelatujące przez płytkę gracza; null, gdy cisza. */
export function flockNow(state: GameState, time: number): Flock | null {
  const haunt = hauntOf(state)
  if (haunt === 'none' || (state.phase.name !== 'explore' && state.phase.name !== 'walk')) return null
  const vision = visionNow(time, FLOCK.period, 401, FLOCK.odds, FLOCK.length)
  if (!vision) return null
  const { cell } = currentPlayer(state)
  const open = DIRS.filter((dir) => passageAt(state.tiles, cell, dir) === 'open')
  return open.length === 0 ? null : { from: open[Math.floor(hash2(vision.seed, 5) * open.length)], t: vision.t, seed: vision.seed }
}

// ---------- Głowa zza muru ----------

export interface Peek {
  cell: Cell
  /** Wokół tego przejścia, licząc od płytki gracza, i z której jego strony wychyla się głowa. */
  dir: Dir
  side: 1 | -1
  /** 0 – schowana, 1 – wychylona. */
  out: number
  seed: number
}
const PEEK = { period: 13, odds: 0.55, length: 4.2 } as const

/** Głowa Zebera w ciemnej, odkrytej komnacie obok gracza. Znika, gdy tylko ktoś tam rusza. */
export function peekNow(state: GameState, time: number): Peek | null {
  if (hauntOf(state) !== 'lurks' || state.phase.name !== 'explore') return null
  const { cell } = currentPlayer(state)
  for (const dir of DIRS) {
    if (passageAt(state.tiles, cell, dir) !== 'open') continue
    const next = tileAt(state.tiles, neighbour(cell, dir))
    if (!next || next.kind !== 'chamber' || next.lit || next.monster || state.players.some((player) => sameCell(player.cell, next))) continue
    const vision = visionNow(time, PEEK.period, 430 + next.x * 17 + next.y * 31, PEEK.odds, PEEK.length)
    if (vision) return { cell: next, dir, side: vision.seed % 2 ? 1 : -1, out: smooth(vision.t * 4.5) * (1 - smooth((vision.t - 0.9) * 14)), seed: vision.seed }
  }
  return null
}
/** O tyle od osi przejścia jest schowana i wychylona głowa. */
export const PEEK_ASIDE = [DOOR + 0.12, DOOR - 0.1] as const

// ---------- Nagłe strachy ----------

/**
 * drop – łeb spada ze stropu do góry nogami, face – wyskakuje prosto w twarz,
 * dash – Zeber pędzi po suficie na gracza i przelatuje mu nad głową, claws – łapy sięgają zza krawędzi obrazu.
 */
export interface Jump {
  kind: 'drop' | 'face' | 'dash' | 'claws'
  t: number
  seed: number
  side: 1 | -1
}
/** Zanim ktoś spotka Zebera, straszy rzadko i z daleka; potem coraz śmielej. */
const JUMP = { lurks: { period: 41, odds: 0.45, kinds: ['drop', 'dash'] }, roams: { period: 23, odds: 0.62, kinds: ['face', 'drop', 'claws', 'dash'] } } as const
const JUMP_LASTS = 1.5

/** Zeber straszy gracza, który spokojnie chodzi po lochu. To tylko obraz i dźwięk: nic nie zabiera i niczego nie przerywa. */
export function jumpNow(state: GameState, time: number): Jump | null {
  const haunt = hauntOf(state)
  if (haunt === 'none' || (state.phase.name !== 'explore' && state.phase.name !== 'walk') || currentPlayer(state).downed) return null
  const { period, odds, kinds } = haunt === 'lurks' ? JUMP.lurks : JUMP.roams
  const vision = visionNow(time, period, 611, odds, JUMP_LASTS)
  return vision && { kind: kinds[Math.floor(hash2(vision.seed, 612) * kinds.length)], t: vision.t, seed: vision.seed, side: vision.seed % 2 ? 1 : -1 }
}

// ---------- Po ścianach i suficie ----------

/** Co robi, gdy nikt go nie atakuje. */
export type Mischief = 'still' | 'claw' | 'scream' | 'stalk' | 'slam' | 'drink'

export interface Den {
  /** Miejsce na obwodzie przekroju komnaty: 0 – podłoga, π/2 – prawa ściana, π – sufit, −π/2 – lewa ściana. */
  angle: number
  mischief: Mischief
  /** Czy musi tam być natychmiast, bo właśnie atakuje. */
  rush: boolean
}

const SPOTS = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const
const PRANKS: readonly Mischief[] = ['claw', 'scream', 'stalk', 'slam', 'claw', 'stalk', 'scream']
/** Tyle sekund zostaje w jednym miejscu. */
const RESTLESS = 5.5

/** Gdzie Zeber chce teraz być i co tam robi. W walce sam wybiera, skąd skoczy. */
export function denOf(state: GameState, active: boolean, elapsed: number, time: number): Den {
  const { phase, phaseId } = state
  if (active && isBossDebut(phase)) return { angle: debutRing(elapsed), mischief: elapsed < DEBUT.right || elapsed > DEBUT.roof ? 'still' : 'claw', rush: elapsed > DEBUT.right }
  if (phase.name === 'turnIntro' && phase.drank) return { angle: 0, mischief: 'drink', rush: false }
  if (active && (isCombat(phase) || isFinisher(phase) || phase.name === 'foeDead')) {
    switch (phase.name) {
      case 'playerRoll':
        return { angle: SPOTS[phaseId % 4], mischief: PRANKS[phaseId % PRANKS.length], rush: false }
      case 'dodge':
        // Skacze dopiero w ostatniej chwili.
        return { angle: elapsed > phase.ms * 0.8 ? 0 : SPOTS[(phase.attack + phaseId) % 4], mischief: phase.attack % 2 ? 'scream' : 'stalk', rush: elapsed > phase.ms * 0.8 }
      case 'foeRolling':
        return { angle: SPOTS[(phaseId + 2) % 4], mischief: 'slam', rush: false }
      default:
        return { angle: 0, mischief: 'still', rush: true }
    }
  }
  const turn = Math.floor(time / RESTLESS)
  return { angle: SPOTS[Math.floor(hash2(turn, 441) * 4)], mischief: PRANKS[Math.floor(hash2(turn, 442) * PRANKS.length)], rush: false }
}

/** Kiedy Zeber, którego nie widać, drapie mury i wrzeszczy; zgadza się z tym, co robi na obrazie. */
export const pranksNow = (time: number): { turn: number; mischief: Mischief } => {
  const turn = Math.floor(time / RESTLESS)
  return { turn, mischief: PRANKS[Math.floor(hash2(turn, 442) * PRANKS.length)] }
}

/** Jak często bije serce, gdy Zeber jest obok: tyle sekund na jedno uderzenie. */
export const PULSE = 1.21

/** Ułożenie na obwodzie przekroju: przesunięcie w prawo, wysokość i obrót, w płytkach i radianach. */
export function onRing(angle: number, kind: TileKind): { side: number; lift: number; turn: number } {
  return { side: Math.sin(angle) * (kind === 'chamber' ? 0.41 : 0.18), lift: ((1 - Math.cos(angle)) / 2) * (CEILING[kind] - 0.015), turn: angle }
}

/** 0–1: ile krwi zalało cały loch i jak czarna jest mgła: odkąd Zeber się pokaże, aż do końca gry. */
export function floodOf(state: GameState, elapsed: number): number {
  const { phase } = state
  // Krew tryska ze szczelin w chwili, gdy Zeber spada na posadzkę.
  if (isBossDebut(phase)) return smooth((elapsed - DEBUT.lands + 250) / 1900)
  return zeberTile(state) || phase.name === 'trophy' || (phase.name === 'foeDead' && phase.kind === 'zeber') ? 1 : 0
}

/** Liczba, która odróżnia od siebie płytki. */
export const saltOf = (cell: Cell): number => cellKey(cell).split('').reduce((sum, char) => sum * 7 + char.charCodeAt(0), 3) % 997

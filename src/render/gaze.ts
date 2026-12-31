import { GAZE } from '../game/config.ts'
import { DIRS } from '../game/dungeon.ts'
import type { Cell, Dir, Tile } from '../game/types.ts'

// Na co gracz patrzy. Kąty są w radianach: 0 to północ i rosną w prawo.

export const QUARTER = Math.PI / 2
export const DEGREE = Math.PI / 180

/** Jak daleko od środka płytki, tuż za progiem, gracz staje, gdy na nią wejdzie. */
export const STAND = 0.34
/** Dopóki inne przejście nie jest wyraźnie bliżej, zostajemy przy dotychczasowym. */
const STICKY = 4 * DEGREE

/** Krok o długości 1 w danym kierunku świata. */
export const vectorOf = (dir: Dir): Cell => ({ x: Math.round(Math.sin(dir * QUARTER)), y: -Math.round(Math.cos(dir * QUARTER)) })

export const distance = (a: Cell, b: Cell): number => Math.hypot(a.x - b.x, a.y - b.y)

/** Najkrótszy obrót z jednego kąta do drugiego: od −π do π, dodatni w prawo. */
export function turnBetween(from: number, to: number): number {
  const full = Math.PI * 2
  return ((((to - from + Math.PI) % full) + full) % full) - Math.PI
}

/** Kąt, pod którym z jednego punktu widać drugi. */
export const bearingTo = (from: Cell, to: Cell): number => Math.atan2(to.x - from.x, from.y - to.y)

/** Miejsce, w którym gracz staje, gdy wejdzie na płytkę, idąc w kierunku `heading`. */
export function standingPlace(tile: Cell, heading: Dir, far = STAND): Cell {
  const { x, y } = vectorOf(heading)
  return { x: tile.x - x * far, y: tile.y - y * far }
}

/** Środek progu między płytką a jej sąsiadem; `beyond` przesuwa punkt dalej, za próg. */
export function thresholdOf(tile: Cell, dir: Dir, beyond = 0): Cell {
  const { x, y } = vectorOf(dir)
  return { x: tile.x + x * (0.5 + beyond), y: tile.y + y * (0.5 + beyond) }
}

/** Kąt, pod którym z miejsca `spot` widać przejście (albo ścianę) po stronie `dir`. */
export const bearingOf = (tile: Tile, spot: Cell, dir: Dir): number => bearingTo(spot, thresholdOf(tile, dir, 0.15))

/**
 * Przejście, na które gracz patrzy: najbliższe środka ekranu z tych, które mieszczą
 * się w zasięgu spojrzenia. Gdy żadne się nie mieści – ściana, na którą patrzy.
 * `breaches` to mury, przez które przeniknie duch: liczą się jak przejścia.
 */
export function aimAt(tile: Tile, spot: Cell, yaw: number, current: Dir, breaches: readonly Dir[] = []): Dir {
  const off = (dir: Dir) => Math.abs(turnBetween(yaw, bearingOf(tile, spot, dir))) - (dir === current ? STICKY : 0)
  const nearest = (dirs: readonly Dir[]) => dirs.reduce((best, dir) => (off(dir) < off(best) ? dir : best))
  const openings = DIRS.filter((dir) => (tile.exits[dir] || tile.portal === dir || breaches.includes(dir)) && off(dir) <= GAZE.exit * DEGREE)
  return nearest(openings.length > 0 ? openings : DIRS)
}

/** Czy gracz dostrzega to, co skrada się z kierunku `from`. */
export const notices = (yaw: number, from: Dir): boolean => Math.abs(turnBetween(yaw, from * QUARTER)) <= GAZE.scare * DEGREE

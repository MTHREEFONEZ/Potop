import { DIRS, passageAt, turnDir } from '../game/dungeon.ts'
import type { Cell, Dir, Tile, Tiles } from '../game/types.ts'
import { bearingTo, DEGREE, distance, QUARTER, thresholdOf, turnBetween, vectorOf } from './gaze.ts'
import { CORRIDOR, DOOR, geometryOf, ROOM, type Panel, type TileGeometry } from './geometry.ts'

// Chodzenie po płytce: zderzenia z murami, progi i trasy. Reguły gry znają tylko
// pole, na którym stoi gracz; gdzie dokładnie na nim jest, wie tylko kamera.

/** Tyle miejsca zajmuje gracz: promień koła wokół jego oczu. */
const BODY = 0.1
/** Tyle zajmują rzeczy stojące na środku komnaty. */
const CHEST_BODY = 0.13
const SPRING_BODY = 0.14
/** Od tylu przed progiem gracz go przekracza, o ile patrzy mniej więcej w tę stronę. */
const REACH = 0.015
const FACING = 62 * DEGREE
/** Przez mur przenika się tylko na wprost, żeby nie zrobić tego niechcący, idąc wzdłuż korytarza. */
const BREACH_FACING = 38 * DEGREE
/** Tak blisko muru są oczy ducha, gdy zaczyna w nim znikać. */
const SKIN = 0.035
/** W takiej odległości od przejścia nogi same zaczynają trafiać w próg. */
const GUIDED = 0.45
const GUIDED_ANGLE = 42 * DEGREE

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))

const isOpening = (tile: Tile, dir: Dir): boolean => tile.exits[dir] || tile.portal === dir

/** Mury i progi, przez które gracz nie przejdzie; zawał sięga aż do łuku. */
const solids = new WeakMap<TileGeometry, readonly Panel[]>()
function solidsOf(tiles: Tiles, tile: Tile): readonly Panel[] {
  const geometry = geometryOf(tiles, tile)
  let panels = solids.get(geometry)
  if (!panels) {
    const { walls, doors } = geometry
    panels = [...walls, ...doors.map(({ dir, arch, border }) => (passageAt(tiles, tile, dir) === 'rubble' ? arch : border))]
    solids.set(geometry, panels)
  }
  return panels
}

/** Jak szeroko trzeba obejść to, co stoi na środku płytki; 0 – środek jest wolny. */
function obstacleOf(tile: Tile): number {
  if (tile.chest) return CHEST_BODY + BODY
  return tile.healing && !(tile.x === 0 && tile.y === 0) ? SPRING_BODY + BODY : 0
}

/** Odsuwa punkt od murów i od tego, co stoi na środku. */
export function settle(tiles: Tiles, tile: Tile, { x, y }: Cell): Cell {
  const round = obstacleOf(tile)
  const away = distance({ x, y }, tile)
  if (round > 0 && away < round) {
    const [dx, dy] = away > 0.001 ? [(x - tile.x) / away, (y - tile.y) / away] : [0, 1]
    x = tile.x + dx * round
    y = tile.y + dy * round
  }
  for (let pass = 0; pass < 2; pass++) {
    for (const { ax, ay, bx, by, nx, ny } of solidsOf(tiles, tile)) {
      const ex = bx - ax
      const ey = by - ay
      const part = ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)
      if (part >= 0 && part <= 1) {
        // Naprzeciw muru liczy się strona, po której stoi się przed nim.
        const front = (x - ax) * nx + (y - ay) * ny
        if (front < BODY && front > -BODY) {
          x += nx * (BODY - front)
          y += ny * (BODY - front)
        }
        continue
      }
      // Obok muru ważny jest tylko jego róg.
      const cx = part < 0 ? ax : bx
      const cy = part < 0 ? ay : by
      const near = Math.hypot(x - cx, y - cy)
      if (near >= BODY || near < 0.001) continue
      x = cx + ((x - cx) / near) * BODY
      y = cy + ((y - cy) / near) * BODY
    }
  }
  return { x, y }
}

/** Kierunek kroku: przy przejściu nogi same trafiają w próg, a skrzynię i źródło obchodzą bokiem. */
export function steer(tile: Tile, spot: Cell, yaw: number): number {
  const round = obstacleOf(tile)
  if (round > 0 && distance(spot, tile) < round + 0.02) {
    const off = turnBetween(yaw, bearingTo(spot, tile))
    if (Math.abs(off) < QUARTER) return yaw + off - (off > 0 ? QUARTER : -QUARTER)
  }
  for (const dir of DIRS) {
    if (!isOpening(tile, dir) || Math.abs(turnBetween(yaw, dir * QUARTER)) > FACING) continue
    const threshold = thresholdOf(tile, dir)
    const off = turnBetween(yaw, bearingTo(spot, threshold))
    if (Math.abs(off) < GUIDED_ANGLE) return yaw + off * 0.85 * clamp01((GUIDED - distance(spot, threshold)) / 0.25)
  }
  return yaw
}

/** Jak daleko od środka płytki jest lico muru albo zawału po stronie `dir`. */
export function wallAt(tiles: Tiles, tile: Tile, dir: Dir): number {
  if (passageAt(tiles, tile, dir) === 'wall') return tile.kind === 'chamber' ? ROOM : CORRIDOR
  const arch = geometryOf(tiles, tile).doors.find((door) => door.dir === dir)!.arch
  const { x, y } = vectorOf(dir)
  return Math.abs((arch.ax - tile.x) * x + (arch.ay - tile.y) * y)
}

/** Droga przez wyrwę: skąd duch znika w murze, gdzie się z niego wyłania i gdzie staje. */
export interface Haunt {
  into: Cell
  out: Cell
  end: Cell
}

export function hauntOf(tiles: Tiles, from: Tile, dir: Dir, to: Tile, stand: number): Haunt {
  const { x, y } = vectorOf(dir)
  const near = wallAt(tiles, from, dir) - SKIN
  const far = wallAt(tiles, to, turnDir(dir, 2))
  const end = Math.min(stand, far - BODY - 0.01)
  return {
    into: { x: from.x + x * near, y: from.y + y * near },
    out: { x: to.x - x * (far - SKIN), y: to.y - y * (far - SKIN) },
    end: { x: to.x - x * end, y: to.y - y * end },
  }
}

/** Próg, przed którym gracz stoi twarzą do przejścia; null, gdy żadnego nie dotyka. */
export function touchedThreshold(tiles: Tiles, tile: Tile, spot: Cell, yaw: number, breaches: readonly Dir[]): Dir | null {
  for (const dir of DIRS) {
    const breach = breaches.includes(dir)
    if (!(breach || isOpening(tile, dir)) || Math.abs(turnBetween(yaw, dir * QUARTER)) > (breach ? BREACH_FACING : FACING)) continue
    const { x, y } = vectorOf(dir)
    const ahead = (spot.x - tile.x) * x + (spot.y - tile.y) * y
    const aside = Math.abs((spot.x - tile.x) * y - (spot.y - tile.y) * x)
    const far = breach || passageAt(tiles, tile, dir) === 'rubble' ? wallAt(tiles, tile, dir) : 0.5
    if (aside < DOOR && ahead > far - BODY - REACH) return dir
  }
  return null
}

/** Skąd gracz walczy, sięga do skrzyni i pije ze źródła: krok od środka, po tej stronie, po której już stoi. */
export function postOf(tiles: Tiles, tile: Tile, spot: Cell, heading: Dir): Cell {
  const dx = spot.x - tile.x
  const dy = spot.y - tile.y
  const behind = vectorOf(heading)
  if (tile.kind === 'corridor') {
    // W korytarzu staje w tej odnodze, w której jest, a ze środka cofa się tam, skąd przyszedł.
    const lean = (dir: Dir): number => {
      const { x, y } = vectorOf(dir)
      return dx * x + dy * y - (behind.x * x + behind.y * y) * 0.08
    }
    const arms = DIRS.filter((dir) => tile.exits[dir])
    const arm = vectorOf(arms.reduce((best, dir) => (lean(dir) > lean(best) ? dir : best)))
    return { x: tile.x + arm.x * 0.36, y: tile.y + arm.y * 0.36 }
  }
  const away = Math.hypot(dx, dy)
  const [ux, uy] = away > 0.06 ? [dx / away, dy / away] : [-behind.x, -behind.y]
  return settle(tiles, tile, { x: tile.x + ux * 0.4, y: tile.y + uy * 0.4 })
}

/** Droga przez próg na sąsiednią płytkę; `door` to część drogi, po której gracz go mija. */
export interface Route {
  door: number
  at: (t: number) => Cell
}

/**
 * Lot nietoperza przez kolejne płytki. `t` rośnie o 1 na płytkę: całkowite wartości to progi, a zakręty
 * są łukami przez środek. Ostatni odcinek, od progu do miejsca lądowania, jest krótszy (patrz `FINAL_LEG`).
 */
export const FINAL_LEG = 0.35
export function flightOf(path: readonly Cell[], start: Cell, end: Cell): (t: number) => Cell {
  const gates = path.slice(1).map((cell, i): Cell => ({ x: (cell.x + path[i].x) / 2, y: (cell.y + path[i].y) / 2 }))
  const mix = (a: Cell, b: Cell, t: number): Cell => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  return (t) => {
    const leg = Math.min(gates.length, Math.floor(t))
    const from = leg === 0 ? start : gates[leg - 1]
    if (leg === gates.length) return mix(from, end, clamp01((t - leg) / FINAL_LEG))
    const s = t - leg
    return mix(mix(from, path[leg], s), mix(path[leg], gates[leg], s), s)
  }
}

export function routeOf(tile: Tile, start: Cell, dir: Dir, end: Cell): Route {
  const threshold = thresholdOf(tile, dir)
  const { x, y } = vectorOf(dir)
  // Z bocznej odnogi korytarza droga skręca łukiem przez środek płytki.
  const bends = tile.kind === 'corridor' && Math.abs((start.x - tile.x) * y - (start.y - tile.y) * x) > CORRIDOR
  const first = bends ? (distance(start, tile) + 0.5) * 0.85 : distance(start, threshold)
  const door = first / (first + distance(threshold, end))
  const mix = (a: Cell, b: Cell, t: number): Cell => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })
  return {
    door,
    at: (t) => {
      if (t >= door) return mix(threshold, end, clamp01((t - door) / (1 - door)))
      const s = t / door
      return bends ? mix(mix(start, tile, s), mix(tile, threshold, s), s) : mix(start, threshold, s)
    },
  }
}

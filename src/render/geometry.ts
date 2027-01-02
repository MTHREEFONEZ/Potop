import { cellKey, DIRS, neighbour, passageAt, sameCell, tileAt, turnDir } from '../game/dungeon.ts'
import type { Cell, Dir, Tile, TileKind, Tiles } from '../game/types.ts'
import { hash2 } from './spray.ts'

// Jedna płytka to kwadrat 1 × 1 ze środkiem w punkcie o współrzędnych całkowitych.
export const DOOR = 0.17
export const CORRIDOR = 0.22
export const ROOM = 0.46
export const FRAME = 0.45

export const CEILING: Record<TileKind, number> = { chamber: 0.95, corridor: 0.62 }

// Przejście kończy się u góry kamiennym łukiem.
export const ARCH_SPRING = 0.31
const ARCH_RISE = 0.17
export const ARCH_TOP = ARCH_SPRING + ARCH_RISE

/** Wysokość łuku w odległości `side` od osi przejścia. */
export const archHeight = (side: number): number =>
  ARCH_SPRING + ARCH_RISE * Math.sqrt(Math.max(0, 1 - (side / DOOR) ** 2))

/** Pionowa płaszczyzna od a do b; (nx, ny) wskazuje stronę, z której ją widać. */
export interface Panel {
  ax: number
  ay: number
  bx: number
  by: number
  nx: number
  ny: number
  seed: number
}

export interface Wall extends Panel {
  /**
   * plain – zwykły mur, front – mur, który w punkcie b kończy się przejściem,
   * jamb – bok przejścia, rubble – zawał w miejscu, gdzie sąsiad nie ma wyjścia,
   * portal – wir teleportu w płytkiej wnęce.
   */
  kind: 'plain' | 'front' | 'jamb' | 'rubble' | 'portal'
}

/** Wyjście z płytki: łuk od strony wnętrza i granica z sąsiednią płytką. */
export interface Door {
  dir: Dir
  arch: Panel
  border: Panel
}

export interface Torch {
  x: number
  y: number
  /** Kierunek od ściany do środka pomieszczenia. */
  nx: number
  ny: number
  /** Wysokość dolnego końca uchwytu nad podłogą. */
  height: number
  seed: number
}

/** Jeden kamień ze sterty, która zasypała przejście. */
export interface Stone {
  x: number
  y: number
  height: number
  size: number
  seed: number
}

/** Ozdoba, która nie wpływa na grę. */
export interface Prop {
  kind: 'skull' | 'bones' | 'chains' | 'nest' | 'chick' | 'hay'
  x: number
  y: number
  height: number
  seed: number
}

/** Kawałek muru, na którym może być coś napisane: środek, kierunek od ściany i szerokość. */
export interface Slab {
  x: number
  y: number
  nx: number
  ny: number
  height: number
  wide: number
  tall: number
  seed: number
}

export interface TileGeometry {
  walls: Wall[]
  doors: Door[]
  /** Łuki wszystkich przejść i wnęki z teleportem. */
  arches: Panel[]
  portal: Panel | null
  torches: Torch[]
  stones: Stone[]
  props: Prop[]
  slabs: Slab[]
}

const START: Cell = { x: 0, y: 0 }
/** Pochodnia w korytarzu wisi obok środka ściany, żeby Czarna dama miała tam miejsce na wyrwę. */
const TORCH_ASIDE = 0.15

const forwardOf = (dir: Dir): readonly [number, number] => [
  dir === 1 ? 1 : dir === 3 ? -1 : 0,
  dir === 0 ? -1 : dir === 2 ? 1 : 0,
]

/** Czy w ścianie jest otwór: przejście albo wnęka z teleportem. */
const isOpening = (tile: Tile, dir: Dir): boolean => tile.exits[dir] || tile.portal === dir

function build(tiles: Tiles, tile: Tile): TileGeometry {
  const out: TileGeometry = { walls: [], doors: [], arches: [], portal: null, torches: [], stones: [], props: [], slabs: [] }
  const chamber = tile.kind === 'chamber'
  const half = chamber ? ROOM : CORRIDOR
  const isStart = sameCell(tile, START)
  let seed = Math.floor(hash2(tile.x * 71 + 5, tile.y * 131 + 11) * 1e6)

  // Punkt opisany względem kierunku: `along` w przód, `side` w prawo.
  const at = (dir: Dir, along: number, side: number): [number, number] => {
    const [fx, fy] = forwardOf(dir)
    const [rx, ry] = forwardOf(turnDir(dir, 1))
    return [tile.x + fx * along + rx * side, tile.y + fy * along + ry * side]
  }
  const panel = (dir: Dir, a: [number, number], b: [number, number], facing: Dir): Panel => {
    const [ax, ay] = at(dir, ...a)
    const [bx, by] = at(dir, ...b)
    const [nx, ny] = forwardOf(facing)
    return { ax, ay, bx, by, nx, ny, seed: seed++ }
  }
  const wall = (kind: Wall['kind'], dir: Dir, a: [number, number], b: [number, number], facing: Dir) => {
    out.walls.push({ ...panel(dir, a, b, facing), kind })
  }
  const torch = (dir: Dir, along: number, side: number, nx: number, ny: number) => {
    const [x, y] = at(dir, along, side)
    out.torches.push({ x, y, nx, ny, height: chamber ? 0.3 : 0.2, seed: seed++ })
  }

  for (const dir of DIRS) {
    const back = turnDir(dir, 2)
    if (!isOpening(tile, dir)) {
      wall('plain', dir, [half, -half], [half, half], back)
    } else {
      const front = chamber ? ROOM : FRAME
      for (const s of [-1, 1]) {
        const inward = turnDir(dir, -s)
        if (!chamber) wall('plain', dir, [half, s * half], [front, s * half], inward)
        wall('front', dir, [front, s * half], [front, s * DOOR], back)
        wall('jamb', dir, [front, s * DOOR], [0.5, s * DOOR], inward)
      }
      const door: Door = {
        dir,
        arch: panel(dir, [front, -DOOR], [front, DOOR], back),
        border: panel(dir, [0.5, -DOOR], [0.5, DOOR], back),
      }
      out.arches.push(door.arch)
      if (tile.portal === dir) {
        out.portal = door.border
        out.walls.push({ ...door.border, kind: 'portal' })
        continue
      }
      out.doors.push(door)
      if (passageAt(tiles, tile, dir) === 'rubble') {
        out.walls.push({ ...door.border, kind: 'rubble' })
        // Od góry: im niżej, tym więcej kamieni i tym są większe.
        // Nadkopany gruz sięga już tylko do połowy przejścia.
        const dug = Math.max(tile.rubble ?? 0, tileAt(tiles, neighbour(tile, dir))?.rubble ?? 0) === 1
        for (let row = dug ? 2 : 0; row < 5; row++) {
          for (let i = 0; i < row + 2; i++) {
            const size = 0.036 + row * 0.005
            const spread = (i / (row + 1) - 0.5) * 2 * Math.min(DOOR - size, 0.07 + row * 0.03)
            const [x, y] = at(dir, 0.485 - row * 0.014, spread)
            out.stones.push({ x, y, height: 0.33 - row * 0.075 + hash2(seed, i) * 0.02, size, seed: seed++ })
          }
        }
      }
    }
  }

  if (tile.lit) {
    if (chamber) {
      const axis = hash2(tile.x + 3, tile.y * 7) < 0.5 ? 0 : 1
      for (const dir of DIRS) {
        if (!isStart && dir % 2 !== axis) continue
        const [fx, fy] = forwardOf(dir)
        const side = isOpening(tile, dir) ? DOOR + 0.13 : 0.2
        torch(dir, ROOM - 0.015, -side, -fx, -fy)
        torch(dir, ROOM - 0.015, side, -fx, -fy)
      }
    } else {
      for (const dir of DIRS) {
        const [fx, fy] = forwardOf(dir)
        if (!tile.exits[dir]) torch(dir, CORRIDOR - 0.01, TORCH_ASIDE, -fx, -fy)
      }
      if (out.torches.length === 0) {
        const slant = Math.SQRT1_2
        torch(0, CORRIDOR, CORRIDOR, -slant, slant)
        torch(2, CORRIDOR, CORRIDOR, slant, -slant)
      }
    }
  }

  const roll = (salt: number) => hash2(tile.x * 37 + salt * 7, tile.y * 53 + salt)
  const prop = (kind: Prop['kind'], [x, y]: [number, number], height: number) => {
    out.props.push({ kind, x, y, height, seed: seed++ })
  }
  const slab = (dir: Dir, along: number, height: number, wide: number, tall: number) => {
    const [x, y] = at(dir, along, 0)
    const [nx, ny] = forwardOf(turnDir(dir, 2))
    out.slabs.push({ x, y, nx, ny, height, wide, tall, seed: seed++ })
  }
  if (chamber && !isStart) {
    // Kości leżą w narożnikach, a łańcuchy wiszą na ślepych ścianach.
    DIRS.forEach((dir) => {
      const luck = roll(dir + 1)
      if (roll(dir + 31) < 0.42) prop('nest', at(dir, 0.35, 0.35), 0)
      else if (roll(dir + 41) < 0.3) prop('hay', at(dir, 0.35, 0.33), 0)
      else if (luck < 0.24) prop('skull', at(dir, 0.36, 0.33 + luck * 0.2), 0)
      else if (luck < 0.46) prop('bones', at(dir, 0.34, 0.24 + luck * 0.2), 0)
      if (!isOpening(tile, dir) && roll(dir + 11) < 0.35) prop('chains', at(dir, ROOM - 0.012, roll(dir + 21) < 0.5 ? 0 : -0.06), 0.24)
      if (roll(dir + 51) < 0.24) prop('chick', at(dir, 0.2 + luck * 0.1, 0.1 + luck * 0.2), 0)
      // Gniazda przyklejone pod stropem, po obu stronach łuków.
      if (roll(dir + 61) < 0.4) prop('nest', at(dir, ROOM - 0.05, roll(dir + 71) < 0.5 ? 0.31 : -0.31), 0.66 + luck * 0.1)
      if (!isOpening(tile, dir)) slab(dir, ROOM - 0.004, 0.4, 0.74, 0.3)
    })
  } else if (!chamber) {
    for (const dir of DIRS) if (!isOpening(tile, dir)) slab(dir, CORRIDOR - 0.004, 0.36, 0.38, 0.22)
  }
  if (!chamber && roll(8) < 0.5) {
    const blind = DIRS.find((dir) => !tile.exits[dir])
    if (blind !== undefined) prop(roll(9) < 0.3 ? 'nest' : roll(9) < 0.65 ? 'chick' : 'hay', at(blind, CORRIDOR - 0.07, roll(10) < 0.5 ? 0.15 : -0.15), 0)
  } else if (!chamber && roll(5) < 0.4) {
    const blind = DIRS.find((dir) => !tile.exits[dir])
    if (blind !== undefined) prop(roll(6) < 0.5 ? 'skull' : 'bones', at(blind, CORRIDOR - 0.05, (roll(7) - 0.5) * 0.2), 0)
  }

  return out
}

/** Jak daleko z punktu (x, y) jest do najbliższej z płaszczyzn w kierunku (dx, dy); Infinity, gdy droga jest wolna. */
export function clearance(panels: readonly Panel[], x: number, y: number, dx: number, dy: number): number {
  let nearest = Infinity
  for (const { ax, ay, bx, by } of panels) {
    const ex = bx - ax
    const ey = by - ay
    const cross = dx * ey - dy * ex
    if (Math.abs(cross) < 1e-9) continue
    const along = ((ax - x) * ey - (ay - y) * ex) / cross
    const part = ((ax - x) * dy - (ay - y) * dx) / cross
    if (along > 0 && along < nearest && part >= 0 && part <= 1) nearest = along
  }
  return nearest
}

const cache = new Map<string, TileGeometry>()

/** Kształt płytki zależy tylko od niej samej i od tego, czy sąsiedzi ją zawalają. */
export function geometryOf(tiles: Tiles, tile: Tile): TileGeometry {
  const passages = DIRS.map((dir) => (passageAt(tiles, tile, dir) === 'rubble' ? 'r' : tile.exits[dir] ? 'o' : 'w')).join('')
  const rubble = [tile.rubble, ...DIRS.map((dir) => tileAt(tiles, neighbour(tile, dir))?.rubble)].join('')
  const key = `${cellKey(tile)}|${rubble}|${tile.kind}|${passages}|${tile.portal}|${tile.lit}`
  let geometry = cache.get(key)
  if (!geometry) {
    geometry = build(tiles, tile)
    cache.set(key, geometry)
  }
  return geometry
}

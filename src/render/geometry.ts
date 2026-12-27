import { cellKey, DIRS, passageAt, sameCell, turnDir } from '../game/dungeon.ts'
import type { Cell, Dir, Tile, Tiles } from '../game/types.ts'
import { hash2 } from './spray.ts'

// Jedna płytka to kwadrat 1 × 1 ze środkiem w punkcie o współrzędnych całkowitych.
export const DOOR = 0.17
export const CORRIDOR = 0.22
export const ROOM = 0.46
const FRAME = 0.45

export interface Wall {
  ax: number
  ay: number
  bx: number
  by: number
  /** Zawał: ściana z kamieni w miejscu, gdzie sąsiad nie ma wyjścia. */
  rubble: boolean
  seed: number
}

export interface Pillar {
  x: number
  y: number
  seed: number
}

/** Linia na podłodze: próg drzwi albo znak na płytce startowej. */
export interface FloorLine {
  ax: number
  ay: number
  bx: number
  by: number
  kind: 'sill' | 'mark'
  seed: number
}

export interface FloorArea {
  minX: number
  minY: number
  maxX: number
  maxY: number
  seed: number
}

export interface Torch {
  x: number
  y: number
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

export interface TileGeometry {
  walls: Wall[]
  pillars: Pillar[]
  lines: FloorLine[]
  floor: FloorArea[]
  torches: Torch[]
  stones: Stone[]
}

const START: Cell = { x: 0, y: 0 }

function build(tiles: Tiles, tile: Tile): TileGeometry {
  const out: TileGeometry = { walls: [], pillars: [], lines: [], floor: [], torches: [], stones: [] }
  const chamber = tile.kind === 'chamber'
  const half = chamber ? ROOM : CORRIDOR
  let seed = Math.floor(hash2(tile.x * 71 + 5, tile.y * 131 + 11) * 1e6)

  // Punkt opisany względem kierunku: `along` w przód, `side` w prawo.
  const at = (dir: Dir, along: number, side: number): [number, number] => {
    const right = turnDir(dir, 1)
    const fx = dir === 1 ? 1 : dir === 3 ? -1 : 0
    const fy = dir === 0 ? -1 : dir === 2 ? 1 : 0
    const rx = right === 1 ? 1 : right === 3 ? -1 : 0
    const ry = right === 0 ? -1 : right === 2 ? 1 : 0
    return [tile.x + fx * along + rx * side, tile.y + fy * along + ry * side]
  }
  const wall = (dir: Dir, a1: number, s1: number, a2: number, s2: number, rubble = false) => {
    const [ax, ay] = at(dir, a1, s1)
    const [bx, by] = at(dir, a2, s2)
    out.walls.push({ ax, ay, bx, by, rubble, seed: seed++ })
  }
  const pillar = (dir: Dir, along: number, side: number) => {
    const [x, y] = at(dir, along, side)
    out.pillars.push({ x, y, seed: seed++ })
  }
  const line = (kind: FloorLine['kind'], [ax, ay]: [number, number], [bx, by]: [number, number]) => {
    out.lines.push({ ax, ay, bx, by, kind, seed: seed++ })
  }
  const area = (dir: Dir, a1: number, a2: number, side: number) => {
    const [ax, ay] = at(dir, a1, -side)
    const [bx, by] = at(dir, a2, side)
    out.floor.push({
      minX: Math.min(ax, bx),
      maxX: Math.max(ax, bx),
      minY: Math.min(ay, by),
      maxY: Math.max(ay, by),
      seed: seed++,
    })
  }
  const torch = (dir: Dir, along: number, side: number) => {
    const [x, y] = at(dir, along, side)
    out.torches.push({ x, y, height: chamber ? 0.3 : 0.2, seed: seed++ })
  }

  area(0, -half, half, half)

  for (const dir of DIRS) {
    if (!tile.exits[dir]) {
      wall(dir, half, -half, half, half)
    } else {
      const front = chamber ? ROOM : FRAME
      const rubble = passageAt(tiles, tile, dir) === 'rubble'
      for (const s of [-1, 1]) {
        if (!chamber) {
          wall(dir, half, s * half, front, s * half)
          pillar(dir, front, s * half)
        }
        wall(dir, front, s * half, front, s * DOOR)
        wall(dir, front, s * DOOR, 0.5, s * DOOR)
        pillar(dir, front, s * DOOR)
      }
      if (!chamber) area(dir, half, front, half)
      area(dir, front, 0.5, DOOR)
      line('sill', at(dir, front, -DOOR), at(dir, front, DOOR))
      if (rubble) {
        wall(dir, 0.5, -DOOR, 0.5, DOOR, true)
        // Od góry: im niżej, tym więcej kamieni i tym są większe.
        for (let row = 0; row < 4; row++) {
          for (let i = 0; i < row + 2; i++) {
            const size = 0.036 + row * 0.006
            const spread = (i / (row + 1) - 0.5) * 2 * Math.min(DOOR - size, 0.06 + row * 0.035)
            const [x, y] = at(dir, 0.48 - row * 0.012, spread)
            out.stones.push({ x, y, height: 0.25 - row * 0.07 + hash2(seed, i) * 0.02, size, seed: seed++ })
          }
        }
      }
    }
    // Narożnik między tą ścianą a następną w prawo. W korytarzu ma sens tylko
    // wtedy, gdy ściany naprawdę się tam załamują.
    if (chamber || tile.exits[dir] === tile.exits[turnDir(dir, 1)]) pillar(dir, half, half)
  }

  if (tile.lit) {
    const isStart = sameCell(tile, START)
    if (chamber) {
      const axis = hash2(tile.x + 3, tile.y * 7) < 0.5 ? 0 : 1
      for (const dir of DIRS) {
        if (!isStart && dir % 2 !== axis) continue
        const side = tile.exits[dir] ? DOOR + 0.11 : 0.2
        torch(dir, ROOM - 0.015, -side)
        torch(dir, ROOM - 0.015, side)
      }
    } else {
      for (const dir of DIRS) if (!tile.exits[dir]) torch(dir, CORRIDOR - 0.01, 0)
      if (out.torches.length === 0) {
        torch(0, CORRIDOR, CORRIDOR)
        torch(2, CORRIDOR, CORRIDOR)
      }
    }
  }

  if (sameCell(tile, START)) {
    const steps = 20
    const point = (i: number): [number, number] => {
      const angle = (i / steps) * Math.PI * 2
      return [tile.x + Math.cos(angle) * 0.2, tile.y + Math.sin(angle) * 0.2]
    }
    for (let i = 0; i < steps; i++) line('mark', point(i), point(i + 1))
  }
  return out
}

const cache = new Map<string, TileGeometry>()

/** Kształt płytki zależy tylko od niej samej i od tego, czy sąsiedzi ją zawalają. */
export function geometryOf(tiles: Tiles, tile: Tile): TileGeometry {
  const passages = DIRS.map((dir) => passageAt(tiles, tile, dir)[0]).join('')
  const key = `${cellKey(tile)}|${tile.kind}|${passages}|${tile.lit}`
  let geometry = cache.get(key)
  if (!geometry) {
    geometry = build(tiles, tile)
    cache.set(key, geometry)
  }
  return geometry
}

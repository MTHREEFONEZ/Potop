import { CHAMBER_CHANCE } from './config.ts'
import { random, type Roll } from './rng.ts'
import type { Cell, Dir, Exits, Tile, TileKind, Tiles, TileShape, TileSpec } from './types.ts'

export const DIRS: readonly Dir[] = [0, 1, 2, 3]

const STEPS: readonly Cell[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
]

/** Obrót o ćwierćobroty: -1 w lewo, 1 w prawo, 2 do tyłu. */
export const turnDir = (dir: Dir, quarters: number): Dir => ((((dir + quarters) % 4) + 4) % 4) as Dir

export const neighbour = (cell: Cell, dir: Dir): Cell => ({
  x: cell.x + STEPS[dir].x,
  y: cell.y + STEPS[dir].y,
})

export const cellKey = (cell: Cell): string => `${cell.x},${cell.y}`

export const tileAt = (tiles: Tiles, cell: Cell): Tile | undefined => tiles[cellKey(cell)]

export const sameCell = (a: Cell, b: Cell): boolean => a.x === b.x && a.y === b.y

/** Wyjścia kształtu względem kierunku marszu (poza wejściem, które jest zawsze). */
const SHAPE_TURNS: Record<TileShape, readonly number[]> = {
  straight: [0],
  left: [-1],
  right: [1],
  cross: [-1, 0, 1],
  fork: [-1, 1],
}

const SHAPE_WEIGHTS: Record<TileShape, number> = { straight: 3, left: 2, right: 2, cross: 2, fork: 2 }
const SHAPES = Object.keys(SHAPE_TURNS) as TileShape[]
const KINDS: readonly TileKind[] = ['corridor', 'chamber']

export function exitsFor(shape: TileShape, heading: Dir): Exits {
  const exits = [false, false, false, false] as [boolean, boolean, boolean, boolean]
  exits[turnDir(heading, 2)] = true
  for (const quarters of SHAPE_TURNS[shape]) exits[turnDir(heading, quarters)] = true
  return exits
}

/**
 * Co widać w danym kierunku:
 * wall – ściana, dark – nieodkryta ciemność, open – przejście, rubble – wyjście
 * zawalone, bo sąsiednia płytka nie ma z tej strony otworu.
 */
export type Passage = 'wall' | 'dark' | 'open' | 'rubble'

export function passageAt(tiles: Tiles, cell: Cell, dir: Dir): Passage {
  const tile = tileAt(tiles, cell)
  if (!tile?.exits[dir]) return 'wall'
  const next = tileAt(tiles, neighbour(cell, dir))
  if (!next) return 'dark'
  return next.exits[turnDir(dir, 2)] ? 'open' : 'rubble'
}

/**
 * Czy po położeniu płytki da się jeszcze gdzieś iść w nieznane? Sprawdzamy tylko
 * wyjścia na „zewnątrz" lochu, bo ciemność otoczona płytkami szybko się kończy.
 */
export function keepsDungeonOpen(tiles: Tiles, cell: Cell, exits: Exits): boolean {
  const all: { x: number; y: number; exits: Exits }[] = [...Object.values(tiles), { ...cell, exits }]
  const taken = new Set(all.map(cellKey))
  const minX = Math.min(...all.map((t) => t.x)) - 1
  const maxX = Math.max(...all.map((t) => t.x)) + 1
  const minY = Math.min(...all.map((t) => t.y)) - 1
  const maxY = Math.max(...all.map((t) => t.y)) + 1

  const outside = new Set<string>([`${minX},${minY}`])
  const queue: Cell[] = [{ x: minX, y: minY }]
  for (let i = 0; i < queue.length; i++) {
    for (const dir of DIRS) {
      const next = neighbour(queue[i], dir)
      const key = cellKey(next)
      if (next.x < minX || next.x > maxX || next.y < minY || next.y > maxY) continue
      if (taken.has(key) || outside.has(key)) continue
      outside.add(key)
      queue.push(next)
    }
  }
  return all.some((tile) => DIRS.some((dir) => tile.exits[dir] && outside.has(cellKey(neighbour(tile, dir)))))
}

/** Losuje dwie różne płytki, z których żadna nie zamknie całego lochu. */
export function drawOffer(tiles: Tiles, target: Cell, heading: Dir, rng: number): Roll<readonly [TileSpec, TileSpec]> {
  const pool = SHAPES.filter((shape) => keepsDungeonOpen(tiles, target, exitsFor(shape, heading))).flatMap((shape) =>
    KINDS.map((kind) => ({
      spec: { kind, shape } satisfies TileSpec,
      weight: SHAPE_WEIGHTS[shape] * (kind === 'chamber' ? CHAMBER_CHANCE : 1 - CHAMBER_CHANCE),
    })),
  )
  const drawn: TileSpec[] = []
  while (drawn.length < 2) {
    const total = pool.reduce((sum, entry) => sum + entry.weight, 0)
    const roll = random(rng)
    rng = roll.rng
    let left = roll.value * total
    let index = pool.findIndex((entry) => (left -= entry.weight) < 0)
    if (index < 0) index = pool.length - 1
    drawn.push(pool.splice(index, 1)[0].spec)
  }
  return { value: [drawn[0], drawn[1]], rng }
}

/** Ile płytek (idąc przejściami) dzieli pole od najbliższych pochodni; 0 = pole jest oświetlone. */
export function distanceToLight(tiles: Tiles, from: Cell): number {
  const steps = new Map<string, number>([[cellKey(from), 0]])
  const queue: Cell[] = [from]
  for (const cell of queue) {
    const step = steps.get(cellKey(cell))!
    if (tileAt(tiles, cell)?.lit) return step
    for (const dir of DIRS) {
      const next = neighbour(cell, dir)
      if (steps.has(cellKey(next)) || passageAt(tiles, cell, dir) !== 'open') continue
      steps.set(cellKey(next), step + 1)
      queue.push(next)
    }
  }
  return steps.size
}

/** Najkrótsza droga na najbliższe pole bez potwora, licząc od pola `from`. */
export function pathToSafety(tiles: Tiles, from: Cell, preferred: Dir): Cell[] {
  const order = [preferred, ...DIRS.filter((dir) => dir !== preferred)]
  const cameFrom = new Map<string, Cell | null>([[cellKey(from), null]])
  const queue: Cell[] = [from]
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i]
    if (i > 0 && !tileAt(tiles, cell)?.rat) {
      const path = [cell]
      for (let prev = cameFrom.get(cellKey(cell)); prev; prev = cameFrom.get(cellKey(prev))) path.unshift(prev)
      return path
    }
    for (const dir of order) {
      const next = neighbour(cell, dir)
      if (passageAt(tiles, cell, dir) !== 'open' || cameFrom.has(cellKey(next))) continue
      cameFrom.set(cellKey(next), cell)
      queue.push(next)
    }
  }
  return [from]
}

import { cellKey, DIRS, exitsFor, neighbour, passageAt } from '../game/dungeon.ts'
import { currentPlayer } from '../game/reducer.ts'
import type { Cell, Dir, GameState, Tile, Tiles, TileSpec } from '../game/types.ts'
import { geometryOf } from './geometry.ts'
import { C, PLAYER_LOOKS, type Color } from './palette.ts'
import { hash2, type PixelBuffer } from './spray.ts'

/** Linia sprayem na płaskim rysunku. */
export function sprayLine(buffer: PixelBuffer, ax: number, ay: number, bx: number, by: number, color: Color, seed: number): void {
  const count = Math.ceil(Math.hypot(bx - ax, by - ay) * 1.15)
  for (let i = 0; i <= count; i++) {
    const t = count ? i / count : 0
    const noise = hash2(i, seed)
    if (noise < 0.14) continue
    const jx = hash2(i, seed + 9) < 0.16 ? 1 : 0
    const jy = hash2(i, seed + 19) < 0.16 ? 1 : 0
    buffer.set(Math.round(ax + (bx - ax) * t) + jx, Math.round(ay + (by - ay) * t) + jy, color)
  }
}

/** Podgląd płytki na karcie wyboru: widok z góry, gracz wchodzi od dołu. */
export function drawTileCard(buffer: PixelBuffer, spec: TileSpec): void {
  const at: Cell = { x: 1000, y: 1000 }
  const tile: Tile = {
    ...at,
    kind: spec.kind,
    exits: exitsFor(spec.shape, 0),
    lit: false,
    visited: true,
    rat: null,
    chest: null,
    items: [],
  }
  const tiles: Tiles = { [cellKey(at)]: tile }
  const { walls, floor } = geometryOf(tiles, tile)
  const size = Math.min(buffer.width, buffer.height) - 6
  const px = (x: number) => buffer.width / 2 + (x - at.x) * size
  const py = (y: number) => buffer.height / 2 + (y - at.y) * size

  for (const area of floor) {
    const width = area.maxX - area.minX
    const height = area.maxY - area.minY
    const count = Math.round(width * height * size * size * 0.17)
    for (let i = 0; i < count; i++) {
      const x = Math.floor(px(area.minX + hash2(i, area.seed) * width))
      const y = Math.floor(py(area.minY + hash2(i, area.seed + 1) * height))
      buffer.set(x, y, C.brown)
      if (hash2(i, area.seed + 2) < 0.4) buffer.set(x + 1, y, C.brown)
    }
  }
  for (const wall of walls) {
    sprayLine(buffer, px(wall.ax), py(wall.ay), px(wall.bx), py(wall.by), C.green, wall.seed)
  }

  // Żółta strzałka pokazuje, którędy wchodzi gracz, a zielone groty – wyjścia.
  const cx = Math.floor(buffer.width / 2)
  const cy = Math.floor(buffer.height / 2)
  const edge = Math.floor(size / 2)
  for (let row = 0; row < 4; row++) for (let x = -row; x <= row; x++) buffer.set(cx + x, cy + edge - 9 + row, C.yellow)
  for (let row = 4; row < 8; row++) for (let x = -1; x <= 1; x++) buffer.set(cx + x, cy + edge - 9 + row, C.yellow)
  for (const dir of DIRS) {
    if (dir === 2 || !tile.exits[dir]) continue
    const f = neighbour({ x: 0, y: 0 }, dir)
    for (let row = 0; row < 4; row++) {
      for (let side = -row; side <= row; side++) {
        const along = edge - 1 - row
        buffer.set(cx + f.x * along - f.y * side, cy + f.y * along + f.x * side, C.greenLight)
      }
    }
  }
}

export interface MapView {
  /** Bok płytki w pikselach (nieparzysty). */
  cell: number
  center: Cell
  /** Czas w sekundach – miga nim znacznik aktywnego gracza. */
  time: number
}

/** Mapa lochu z lotu ptaka. */
export function drawMap(buffer: PixelBuffer, state: GameState, view: MapView): void {
  const { cell, center, time } = view
  const middle = (cell - 1) / 2
  const lane = cell >= 9 ? Math.max(1, Math.floor(middle * 0.3)) : 0
  const originX = Math.floor(buffer.width / 2) - middle
  const originY = Math.floor(buffer.height / 2) - middle
  const left = (tile: Cell) => originX + (tile.x - center.x) * cell
  const top = (tile: Cell) => originY + (tile.y - center.y) * cell

  buffer.clear(C.black)

  for (const tile of Object.values(state.tiles)) {
    const x0 = left(tile)
    const y0 = top(tile)
    if (x0 + cell < 0 || y0 + cell < 0 || x0 > buffer.width || y0 > buffer.height) continue
    const room = tile.kind === 'chamber' ? middle - 1 : lane
    const inside = (dx: number, dy: number): boolean => {
      if (Math.abs(dx) <= room && Math.abs(dy) <= room) return true
      if (Math.abs(dx) <= lane && Math.abs(dy) <= middle) return tile.exits[dy < 0 ? 0 : 2]
      if (Math.abs(dy) <= lane && Math.abs(dx) <= middle) return tile.exits[dx > 0 ? 1 : 3]
      return false
    }
    for (let dy = -middle; dy <= middle; dy++) {
      for (let dx = -middle; dx <= middle; dx++) {
        const x = x0 + middle + dx
        const y = y0 + middle + dy
        if (inside(dx, dy)) {
          if (hash2(x0 * 31 + dx, y0 * 17 + dy) < 0.34) buffer.set(x, y, tile.lit ? C.brownLight : C.brown)
        } else if (inside(dx - 1, dy) || inside(dx + 1, dy) || inside(dx, dy - 1) || inside(dx, dy + 1)) {
          buffer.set(x, y, C.green)
        }
      }
    }
    for (const dir of DIRS) {
      const passage = passageAt(state.tiles, tile, dir)
      if (passage !== 'rubble' && passage !== 'dark') continue
      const step = neighbour({ x: 0, y: 0 }, dir)
      for (let side = -lane; side <= lane; side++) {
        const x = x0 + middle + step.x * middle + (step.x === 0 ? side : 0)
        const y = y0 + middle + step.y * middle + (step.y === 0 ? side : 0)
        // Szary = zawał, kropka = nieodkryta droga.
        if (passage === 'rubble') buffer.set(x, y, C.greyMid)
        else if (side === 0) buffer.set(x, y, C.steel)
      }
    }
    drawMarks(marker(buffer, x0 + middle, y0 + middle, cell), tile, cell)
  }

  const shared = cellKey(state.players[0].cell) === cellKey(state.players[1].cell)
  state.players.forEach((player, index) => {
    const active = index === state.current
    if (active && time % 0.8 > 0.6) return
    const look = PLAYER_LOOKS[index]
    const shift = shared && cell >= 9 ? Math.round(cell / 4) * (index === 0 ? -1 : 1) : 0
    const mark = marker(buffer, left(player.cell) + middle + shift, top(player.cell) + middle, cell)
    drawArrow(mark, player.dir, look.light, cell >= 7, player.downed)
  })
}

type Marker = (dx: number, dy: number, color: Color) => void

/** Rysuje znaczki wokół środka płytki; na dużej mapie każdy ich piksel jest większy. */
function marker(buffer: PixelBuffer, x: number, y: number, cell: number): Marker {
  const zoom = cell >= 19 ? 2 : 1
  return (dx, dy, color) => {
    for (let oy = 0; oy < zoom; oy++) for (let ox = 0; ox < zoom; ox++) buffer.set(x + dx * zoom + ox, y + dy * zoom + oy, color)
  }
}

function drawMarks(mark: Marker, tile: Tile, cell: number): void {
  const big = cell >= 9
  if (tile.x === 0 && tile.y === 0 && big) {
    // Płytka startowa: czerwone narożniki.
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const [dx, dy] of [[4, 4], [3, 4], [4, 3]]) mark(dx * sx, dy * sy, C.red)
  }
  if (tile.rat) {
    const shape = big ? [[-1, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [0, 1]] : [[0, 0]]
    for (const [dx, dy] of shape) mark(dx, dy, C.rose)
  }
  if (tile.chest) {
    const color = tile.chest === 'closed' ? C.yellow : C.greyDark
    const shape = big ? [[-1, 0], [0, 0], [1, 0], [-1, -1], [0, -1], [1, -1]] : [[0, 0]]
    for (const [dx, dy] of shape) mark(dx, dy, color)
    if (big && tile.chest === 'closed') mark(0, 0, C.brown)
  }
  if (tile.items.length > 0) {
    mark(0, big ? 2 : 0, C.yellow)
    if (big) mark(1, 2, C.orange)
  }
}

function drawArrow(mark: Marker, dir: Dir, color: Color, big: boolean, downed: boolean): void {
  if (!big) {
    mark(0, 0, color)
    return
  }
  if (downed) {
    for (let dx = -2; dx <= 2; dx++) mark(dx, 1, color)
    return
  }
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) mark(dx, dy, C.black)
  // Grot skierowany tam, gdzie patrzy gracz.
  const f = neighbour({ x: 0, y: 0 }, dir)
  for (let along = 2; along >= -2; along--) {
    const wide = along === 2 ? 0 : along >= 0 ? 1 : 2
    for (let side = -wide; side <= wide; side++) {
      if (along === -2 && side === 0) continue
      mark(f.x * along - f.y * side, f.y * along + f.x * side, color)
    }
  }
}

/** Dobiera bok płytki tak, żeby cała mapa zmieściła się w okienku. */
export function fitMap(state: GameState, width: number, height: number): Omit<MapView, 'time'> {
  const all = Object.values(state.tiles)
  const minX = Math.min(...all.map((t) => t.x))
  const maxX = Math.max(...all.map((t) => t.x))
  const minY = Math.min(...all.map((t) => t.y))
  const maxY = Math.max(...all.map((t) => t.y))
  for (const cell of [23, 19, 15, 13, 11, 9, 7, 5]) {
    // Środek zaokrąglamy do całej płytki, stąd zapas jednej płytki.
    if ((maxX - minX + 2) * cell <= width && (maxY - minY + 2) * cell <= height) {
      return { cell, center: { x: Math.round((minX + maxX) / 2), y: Math.round((minY + maxY) / 2) } }
    }
  }
  return { cell: 5, center: currentPlayer(state).cell }
}

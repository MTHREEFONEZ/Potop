import { cellKey, DIRS, exitsFor, neighbour, passageAt } from '../game/dungeon.ts'
import { currentPlayer } from '../game/reducer.ts'
import type { Cell, Dir, GameState, Tile, Tiles, TileSpec } from '../game/types.ts'
import { CORRIDOR, DOOR, geometryOf, ROOM } from './geometry.ts'
import { C, PLAYER_LOOKS, tones, type Color } from './palette.ts'
import { Brush, hash2, type Ink, type PixelBuffer } from './spray.ts'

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

const EARTH = tones(9, '#1e1213', '#4a2c26', '#734530', '#9c6a44')
const LIT_EARTH = tones(9, '#5b3a24', '#a06c3c', '#d9a066', '#f3cf96')
const HEDGE: Ink = { ramp: tones(7, '#1f3a18', '#3f6f27', '#6abe30', '#b2ee6a'), edge: tones(2, '#0d1a0b', '#0d1a0b')[0], grain: 1.4 }
const ENTRY: Ink = { ramp: tones(6, '#b98a1c', '#fbf236', '#fffbd0'), edge: C.black, grain: 0.5 }
const EXIT: Ink = { ramp: tones(6, '#3f7a24', '#99e550', '#e2ffc0'), edge: C.black, grain: 0.5 }

/** Podgląd płytki na karcie wyboru: widok z góry, gracz wchodzi od dołu. */
export function drawTileCard(buffer: PixelBuffer, spec: TileSpec): void {
  const at: Cell = { x: 1000, y: 1000 }
  const tile: Tile = {
    ...at,
    kind: spec.kind,
    exits: exitsFor(spec.shape, 0),
    lit: false,
    windy: false,
    visited: true,
    rat: null,
    chest: null,
    items: [],
  }
  const tiles: Tiles = { [cellKey(at)]: tile }
  const { walls } = geometryOf(tiles, tile)
  const size = Math.min(buffer.width, buffer.height) * 0.9
  const midX = buffer.width / 2
  const midY = buffer.height / 2

  const room = spec.kind === 'chamber' ? ROOM : CORRIDOR
  const lane = spec.kind === 'chamber' ? DOOR : CORRIDOR
  for (let y = 0; y < buffer.height; y++) {
    for (let x = 0; x < buffer.width; x++) {
      const dx = (x + 0.5 - midX) / size
      const dy = (y + 0.5 - midY) / size
      const ax = Math.abs(dx)
      const ay = Math.abs(dy)
      if (ax > 0.5 || ay > 0.5) continue
      const inRoom = ax < room && ay < room
      const inLane = (ax < lane && tile.exits[dy < 0 ? 0 : 2]) || (ay < lane && tile.exits[dx > 0 ? 1 : 3])
      if (!inRoom && !inLane) continue
      // Płyty podłogi: każda ma swój odcień, a między nimi biegną ciemne fugi.
      const row = Math.floor((dy + 0.5) * 9)
      const u = (dx + 0.5) * 7 + (row % 2) * 0.5
      const seam = Math.min(u - Math.floor(u), (dy + 0.5) * 9 - row) < 0.14
      const level = 0.3 + hash2(Math.floor(u) + row * 31, 64) * 0.34 + (hash2(x + y * 97, 61) - 0.5) * 0.24 + (0.5 - Math.max(ax, ay)) * 0.3
      buffer.set(x, y, EARTH[Math.max(0, Math.min(8, Math.floor((seam ? level * 0.45 : level) * 9)))])
    }
  }
  const b = new Brush(buffer, { x: midX, y: midY, scale: size, seed: 7 })
  for (const wall of walls) {
    b.line(wall.ax - at.x, at.y - wall.ay, wall.bx - at.x, at.y - wall.by, 0.021, 0.021, HEDGE, 0.6)
  }

  // Żółta strzałka pokazuje, którędy wchodzi gracz, a zielone groty – wyjścia.
  const arrow = new Brush(buffer, { x: midX, y: midY, scale: size, seed: 7 })
  arrow.rect(-0.03, -0.46, 0.03, -0.34, ENTRY, 0.2)
  arrow.poly([[-0.095, -0.35], [0.095, -0.35], [0, -0.23]], ENTRY, 0.2)
  for (const dir of DIRS) {
    if (dir === 2 || !tile.exits[dir]) continue
    new Brush(buffer, { x: midX, y: midY, scale: size, seed: 7, turn: (-dir * Math.PI) / 2 }).poly([[-0.085, 0.37], [0.085, 0.37], [0, 0.48]], EXIT, 0.2)
  }
}

export interface MapView {
  /** Bok płytki w pikselach (nieparzysty). */
  cell: number
  center: Cell
  /** Czas w sekundach – miga nim znacznik aktywnego gracza. */
  time: number
}

/** Od tego boku płytka ma dość miejsca na rysunki zamiast kropek. */
const ROOMY = 11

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
    const start = tile.x === 0 && tile.y === 0
    for (let dy = -middle; dy <= middle; dy++) {
      for (let dx = -middle; dx <= middle; dx++) {
        const x = x0 + middle + dx
        const y = y0 + middle + dy
        if (inside(dx, dy)) {
          const grain = hash2(x0 * 31 + dx, y0 * 17 + dy)
          const ramp = tile.lit ? LIT_EARTH : EARTH
          buffer.set(x, y, ramp[2 + Math.floor(grain * 3)])
          // Czerwony krąg na płytce startowej.
          const r = Math.hypot(dx, dy) / cell
          if (start && cell >= ROOMY && r > 0.24 && r < 0.33) buffer.set(x, y, grain < 0.8 ? C.red : C.rose)
        } else if (inside(dx - 1, dy) || inside(dx + 1, dy) || inside(dx, dy - 1) || inside(dx, dy + 1)) {
          buffer.set(x, y, hash2(x, y) < 0.3 ? C.greenDark : C.green)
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
        else if (side === 0 || (cell >= 15 && Math.abs(side) === 1)) buffer.set(x, y, C.steel)
      }
    }
    if (cell >= ROOMY) drawMarks(buffer, tile, x0 + middle + 0.5, y0 + middle + 0.5, cell / 11)
    else drawDots(buffer, tile, x0 + middle, y0 + middle)
  }

  const shared = cellKey(state.players[0].cell) === cellKey(state.players[1].cell)
  state.players.forEach((player, index) => {
    const active = index === state.current
    if (active && time % 0.8 > 0.6) return
    const look = PLAYER_LOOKS[index]
    const shift = shared && cell >= 9 ? Math.round(cell / 4) * (index === 0 ? -1 : 1) : 0
    const x = left(player.cell) + middle + shift
    const y = top(player.cell) + middle
    if (cell >= ROOMY) drawArrow(buffer, x + 0.5, y + 0.5, cell / 11, player.dir, look.cloth, player.downed)
    else for (let dy = 0; dy < (cell >= 7 ? 2 : 1); dy++) for (let dx = 0; dx < (cell >= 7 ? 2 : 1); dx++) buffer.set(x + dx, y + dy, look.light)
  })
}

const SNOUT: Ink = { ramp: tones(5, '#a53a47', '#d95763', '#ffb0a8'), grain: 0.4 }
const PLANK: Ink = { ramp: tones(4, '#8a5a2c', '#c98a48'), grain: 0.4 }
const BRASS: Ink = { ramp: tones(4, '#dba425', '#fbf236'), grain: 0.3 }
const DARK: Ink = { ramp: [C.black] }
const BREEZE: Ink = { ramp: tones(3, '#9fb8dc', '#e6f0ff') }

/** Znaczki na płytce; płytka ma tu bok 11 jednostek. */
function drawMarks(buffer: PixelBuffer, tile: Tile, x: number, y: number, scale: number): void {
  const b = new Brush(buffer, { x, y, scale, seed: 5 })
  if (tile.windy) {
    // Trzy smugi wiatru w rogu komnaty.
    for (const [row, long] of [[0, 3.2], [1, 4.2], [2, 2.6]]) b.line(-4, 3.8 - row * 1.3, -4 + long, 3.8 - row * 1.3, 0.3, 0.24, BREEZE, 0.1)
  }
  if (tile.rat) {
    // Najpierw czarny obrys, potem pyszczek z uszami.
    for (const [ink, grow] of [[DARK, 0.8], [SNOUT, 0]] as const) {
      for (const s of [-1, 1]) b.ellipse(s * 1.9, 2, 1.3 + grow, 1.3 + grow, ink, 0.1)
      b.poly([[-2.7 - grow, 1.6 + grow], [2.7 + grow, 1.6 + grow], [0, -3 - grow * 1.6]], ink, 0.1)
    }
    for (const s of [-1, 1]) b.ellipse(s * 0.95, 0.4, 0.45, 0.45, DARK, 0.05)
  }
  if (tile.chest) {
    b.rect(-3.6, -2.8, 3.6, 3, DARK, 0.1)
    b.rect(-2.8, -2, 2.8, 0.6, PLANK, 0.1)
    b.rect(-2.8, 1.1, 2.8, 2.3, PLANK, 0.1, 0.25)
    b.rect(-0.8, -0.8, 0.8, 1.4, BRASS, 0.1)
  }
  if (tile.items.length > 0) {
    b.ellipse(-1.4, -2.6, 1.3, 1.3, BRASS, 0.1)
    b.line(-0.4, -2.6, 2.8, -2.6, 0.5, 0.5, BRASS, 0.1)
    b.line(2.4, -2.6, 2.4, -4, 0.45, 0.45, BRASS, 0.1)
  }
}

/** Na bardzo małej mapie znaczki to tylko kropki. */
function drawDots(buffer: PixelBuffer, tile: Tile, x: number, y: number): void {
  const color = tile.rat ? C.rose : tile.chest ? C.yellow : tile.items.length > 0 ? C.orange : tile.windy ? C.pale : null
  if (color !== null) for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) buffer.set(x + dx, y + dy, color)
}

/** Grot skierowany tam, gdzie patrzy gracz; leżący gracz to pozioma kreska. */
function drawArrow(buffer: PixelBuffer, x: number, y: number, scale: number, dir: Dir, cloth: readonly Color[], downed: boolean): void {
  const ink: Ink = { ramp: cloth.slice(6), grain: 0.2 }
  const b = new Brush(buffer, { x, y, scale, seed: 5, turn: downed ? 0 : (-dir * Math.PI) / 2, sun: [0, 0, 1] })
  if (downed) {
    b.line(-2.4, 0, 2.4, 0, 1.9, 1.9, DARK, 0.1)
    b.line(-2.4, 0, 2.4, 0, 1.1, 1.1, ink, 0.1)
    return
  }
  b.poly([[0, 5.4], [-4.2, -3.8], [4.2, -3.8]], DARK, 0.1)
  b.poly([[0, 3.8], [-2.9, -2.8], [0, -1.5]], ink, 0.1, 0.4)
  b.poly([[0, 3.8], [0, -1.5], [2.9, -2.8]], ink, 0.1, 0.1)
}

/** Dobiera bok płytki tak, żeby cała mapa zmieściła się w okienku. */
export function fitMap(state: GameState, width: number, height: number): Omit<MapView, 'time'> {
  const all = Object.values(state.tiles)
  const minX = Math.min(...all.map((t) => t.x))
  const maxX = Math.max(...all.map((t) => t.x))
  const minY = Math.min(...all.map((t) => t.y))
  const maxY = Math.max(...all.map((t) => t.y))
  for (const cell of [33, 29, 25, 21, 17, 15, 13, 11, 9, 7, 5]) {
    // Środek zaokrąglamy do całej płytki, stąd zapas jednej płytki.
    if ((maxX - minX + 2) * cell <= width && (maxY - minY + 2) * cell <= height) {
      return { cell, center: { x: Math.round((minX + maxX) / 2), y: Math.round((minY + maxY) / 2) } }
    }
  }
  return { cell: 5, center: currentPlayer(state).cell }
}

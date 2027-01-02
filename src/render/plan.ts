import { DURATION } from '../game/config.ts'
import { cellKey, DIRS, inGlow, joinAt, neighbour, passageAt, portalsAwake, sameCell, tileAt, turnDir } from '../game/dungeon.ts'
import { currentPlayer, isSpell, isWeapon, otherIndexes, plannedTile, trailsOf } from '../game/reducer.ts'
import type { Cell, Dir, GameState, MonsterKind, Phase, Tile, Tiles } from '../game/types.ts'
import { bitmap, drawBitmap, drawCentered, enlarge, recolor, rotate, type Bitmap } from './bitmap.ts'
import { C, pack, PLAYER_LOOKS, type Color } from './palette.ts'
import { hash2, type PixelBuffer } from './spray.ts'

// Plany z lotu ptaka: mapa i podgląd nowej płytki. Każda płytka to wyraźny kwadrat z równych pikseli.

interface TileColors {
  floor: Color
  /** Fugi między płytami podłogi (widać je na większych płytkach). */
  seam: Color
  wall: Color
  /** Lita skała wokół korytarza. */
  rock: Color
}

const colors = (floor: string, seam: string, wall: string, rock: string): TileColors => ({
  floor: pack(floor),
  seam: pack(seam),
  wall: pack(wall),
  rock: pack(rock),
})

const LIT = colors('#c98f58', '#a5703f', '#6abe30', '#33251f')
const DARK = colors('#3d2631', '#2c1b26', '#39522a', '#15111a')
const WINDY = colors('#2f3d60', '#232e4a', '#4a6884', '#15111a')
/** Płytki, które Szamanka oświetliła na tę turę. */
const GLOW = colors('#4f9f98', '#357a75', '#9ff2dc', '#142a2d')
const CARD = colors('#8f563b', '#663931', '#99e550', '#1b2016')
/** Teleport w ścianie: działający i uśpiony. */
const RIFT = { awake: [pack('#5fe0b8'), pack('#e8fff0')], asleep: [pack('#0f5c52'), pack('#1f9a82')] } as const

/** Połowa szerokości przejścia na płytce o danym boku. */
const laneOf = (side: number): number => Math.max(1, Math.round(side * 0.15))

type Plan = Pick<Tile, 'kind' | 'exits' | 'portal'>

/** Rysuje płytkę z lewym górnym rogiem w (left, top). Bok musi być nieparzysty. */
function drawTile(buffer: PixelBuffer, tile: Plan, left: number, top: number, side: number, ink: TileColors, awake = false): void {
  const middle = (side - 1) / 2
  const lane = laneOf(side)
  const thick = side >= 21 ? 2 : 1
  const room = tile.kind === 'chamber' ? middle - thick : lane
  const slab = side >= 40 ? 8 : side >= 15 ? 4 : 0
  const isFloor = (dx: number, dy: number): boolean => {
    if (Math.abs(dx) > middle || Math.abs(dy) > middle) return false
    if (Math.abs(dx) <= room && Math.abs(dy) <= room) return true
    if (Math.abs(dx) <= lane) return tile.exits[dy < 0 ? 0 : 2]
    return Math.abs(dy) <= lane && tile.exits[dx > 0 ? 1 : 3]
  }
  const nearFloor = (dx: number, dy: number): boolean => {
    for (let y = -thick; y <= thick; y++) for (let x = -thick; x <= thick; x++) if (isFloor(dx + x, dy + y)) return true
    return false
  }
  for (let dy = -middle; dy <= middle; dy++) {
    for (let dx = -middle; dx <= middle; dx++) {
      let color = ink.rock
      if (isFloor(dx, dy)) {
        const row = Math.floor((dy + middle) / slab)
        const seam = slab > 0 && ((dy + middle) % slab === 0 || (dx + middle + (row % 2) * (slab / 2)) % slab === 0)
        color = seam ? ink.seam : ink.floor
      } else if (nearFloor(dx, dy)) color = ink.wall
      buffer.set(left + middle + dx, top + middle + dy, color)
    }
  }
  if (tile.portal === null) return
  // Teleport świeci we wnęce muru.
  const step = neighbour(ORIGIN, tile.portal)
  const [glow, core] = RIFT[awake ? 'awake' : 'asleep']
  for (let deep = room; deep <= middle; deep++) {
    for (let across = -lane; across <= lane; across++) {
      const x = step.x * deep + (step.x === 0 ? across : 0)
      const y = step.y * deep + (step.y === 0 ? across : 0)
      buffer.set(left + middle + x, top + middle + y, Math.abs(across) < lane / 2 && deep < middle ? core : glow)
    }
  }
}

const ORIGIN: Cell = { x: 0, y: 0 }

const ENTRY_ARROW = bitmap('...kkk...', '..kkYkk..', '.kkYYYkk.', 'kkYYYYYkk', 'kYYYYYYYk', 'kkkYYYkkk', '..kYYYk..', '..kYyYk..', '..kyyyk..', '..kkkkk..')

/** Znaki na granicach nowej płytki: droga w nieznane, połączenie i zawał. */
export const JOIN_MARKS = {
  road: bitmap('....k....', '...kGk...', '..kGGGk..', '.kGGGGGk.', 'kGGGGGGGk', 'kkkkkkkkk'),
  link: bitmap('....k....', '...kCk...', '..kCCCk..', '.kCCCCCk.', '.kkCCCkk.', '.kkCCCkk.', '.kCCCCCk.', '..kCCCk..', '...kCk...', '....k....'),
  blocked: bitmap('.kk...kk.', 'kRRk.kRRk', 'kRRRkRRRk', '.kRRRRRk.', '..kRRRk..', '.kRRRRRk.', 'kRRRkRRRk', 'kRRk.kRRk', '.kk...kk.'),
} as const

type Choosing = Extract<Phase, { name: 'choose' }>

/** Bok płytki razem z odstępem na podglądzie i bok całego podglądu: trzy na trzy płytki. */
const NEAR_CELL = 40
export const NEARBY_SIZE = NEAR_CELL * 3 + 1

/**
 * Nowa płytka i osiem pól wokół niej, widziane w stronę marszu: gracz stoi na
 * dole i patrzy w górę.
 */
export function drawPlacement(buffer: PixelBuffer, state: GameState, phase: Choosing): void {
  const { target, dir: heading } = phase
  const tiles: Tiles = { ...state.tiles, [cellKey(target)]: plannedTile(phase, state.world) }
  const awake = portalsAwake(tiles)
  const side = NEAR_CELL - 1
  const middle = (side - 1) / 2
  const [ahead, right] = [neighbour(ORIGIN, heading), neighbour(ORIGIN, turnDir(heading, 1))]
  for (let row = -1; row <= 1; row++) {
    for (let column = -1; column <= 1; column++) {
      const cell = { x: target.x + right.x * column - ahead.x * row, y: target.y + right.y * column - ahead.y * row }
      const left = 1 + (column + 1) * NEAR_CELL
      const top = 1 + (row + 1) * NEAR_CELL
      const tile = tileAt(tiles, cell)
      if (!tile) {
        drawUnknown(buffer, left, top, side)
        continue
      }
      const fresh = row === 0 && column === 0
      const ink = fresh ? CARD : inkOf(tile, state.glow)
      const turned: Plan = {
        kind: tile.kind,
        exits: [tile.exits[heading], tile.exits[turnDir(heading, 1)], tile.exits[turnDir(heading, 2)], tile.exits[turnDir(heading, 3)]],
        portal: tile.portal === null ? null : turnDir(tile.portal, -heading),
      }
      const midX = left + middle
      const midY = top + middle
      drawTile(buffer, turned, left, top, side, ink, awake)
      if (sameCell(tile, ORIGIN)) drawCircle(buffer, midX, midY, side)
      if (!fresh) drawGaps(buffer, tiles, tile, heading, midX, midY, side, ink)
      const mark = marksOf(tile, LARGE) ?? placeOf(tile, LARGE)
      const own = sameCell(cell, currentPlayer(state).cell)
      if (tile.windy) drawBitmap(buffer, enlarge(LARGE.wind), left + 3, top + 3)
      if (own) drawCentered(buffer, enlarge(PLAYER_MARKS[state.current].large.facing[0]), midX + 0.5 - (mark ? 7 : 0), midY + 2.5)
      if (mark) drawCentered(buffer, enlarge(mark), midX + 0.5 + (own ? 8 : 0), midY + 0.5 + (own ? 5 : 0))
    }
  }
  // Na wierzchu: jak nowa płytka łączy się z każdym z czterech sąsiadów.
  const middleOfAll = (NEARBY_SIZE - 1) / 2
  for (const dir of DIRS) {
    const join = joinAt(tiles, target, turnDir(dir, heading))
    const step = neighbour(ORIGIN, dir)
    const reach = join === 'road' ? middle - 3 : middle + 1
    if (dir === 2) drawCentered(buffer, ENTRY_ARROW, middleOfAll + 0.5, middleOfAll + middle + 1.5)
    else if (join !== 'wall') drawCentered(buffer, rotate(JOIN_MARKS[join], dir), middleOfAll + 0.5 + step.x * reach, middleOfAll + 0.5 + step.y * reach)
  }
}

/** Nieodkryte pole: rzadkie kropki w mroku. */
function drawUnknown(buffer: PixelBuffer, left: number, top: number, side: number): void {
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) if (hash2(left + x, top + y) < 0.05) buffer.set(left + x, top + y, DARK.seam)
  }
}

interface MarkSet {
  monsters: Record<MonsterKind, Bitmap>
  chest: Bitmap
  key: Bitmap
  scroll: Bitmap
  weapon: Bitmap
  wind: Bitmap
  heart: Bitmap
  portal: Bitmap
  /** Gracz patrzący na północ i gracz leżący na ziemi; biel zastąpi kolor płaszcza. */
  player: Bitmap
  fallen: Bitmap
}

const SMALL_SKULL = ['.III.', 'IkIkI', 'IIIII', '.III.', '.I.I.']
const LARGE_SKULL = ['..kkkkk..', '.kIIIIIk.', 'kIIIIIIIk', 'kIkkIkkIk', 'kIkkIkkIk', 'kIIIkIIIk', '.kIIIIIk.', '.kIkIkIk.', '..kkkkk..']
const tint = (rows: readonly string[], from: string, to: string): string[] => rows.map((row) => row.replaceAll(from, to))

const SMALL: MarkSet = {
  monsters: {
    rat: bitmap('P...P', 'RRRRR', 'RkRkR', '.RRR.', '..P..'),
    keeper: bitmap('VVVVV', ...tint(SMALL_SKULL.slice(1, 4), 'I', 'Y'), '.Y.Y.'),
    swordsman: bitmap(...tint(SMALL_SKULL, 'I', 'w')),
    axeman: bitmap('R...R', ...tint(SMALL_SKULL.slice(1), 'I', 'O')),
    bies: bitmap('I.I.I', '.IbI.', 'bYbYb', '.bbb.', '.RRR.'),
    licho: bitmap('.III.', 'IIIII', 'IwRwI', 'IIIII', '.kIk.'),
    wapierz: bitmap('R...R', 'RbRbR', 'RwbwR', 'RbbbR', '.R.R.'),
    utopiec: bitmap('.GGG.', 'GwGwG', 'GGGGG', 'C.G.C', '.CCC.'),
    zeber: bitmap('w.w.w', 'hhhh.', 'hwhII', 'hhhh.', 'w.w.w'),
  },
  chest: bitmap('.....', 'BBBBB', 'yyYyy', 'BBYBB', 'BBBBB'),
  key: bitmap('.YYY.', '.Y.Y.', '.YYY.', '..Y..', '..YY.'),
  scroll: bitmap('IIIII', '.IRI.', '.RIR.', '.IRI.', 'IIIII'),
  weapon: bitmap('....w', '...w.', 'y.w..', '.y...', 'B.y..'),
  wind: bitmap('CCC', '..C'),
  heart: bitmap('.R.R.', 'RPRRR', 'RRRRr', '.RRr.', '..r..'),
  portal: bitmap('.TTT.', 'Tt.tT', 'T.w.T', 'Tt.tT', '.TTT.'),
  player: bitmap('..k..', '.kwk.', 'kwwwk', 'wwwww', 'kwkwk'),
  fallen: bitmap('kkkkk', 'wwwww', 'kkkkk'),
}

const LARGE: MarkSet = {
  monsters: {
    rat: bitmap('kk.....kk', 'kPkkkkkPk', 'kRRRRRRRk', 'kRkRRRkRk', 'kRRRRRRRk', '.kRRRRRk.', '..kRRRk..', '...kPk...', '....k....'),
    keeper: bitmap('.kkkkkkk.', 'kVVVVVVVk', 'kVkkkkkVk', 'kVIkIkIVk', 'kVIIIIIVk', 'kVkIkIkVk', 'kVkkkkYYk', 'kVVkkYkYk', '.kkk.kYYk'),
    swordsman: bitmap(...LARGE_SKULL),
    axeman: bitmap('kRk...kRk', 'kRkkkkkRk', 'kIIIIIIIk', 'kIRRIRRIk', 'kIRRIRRIk', 'kIIIkIIIk', '.kIIIIIk.', '.kIkIkIk.', '..kkkkk..'),
    bies: bitmap('kI.kIk.Ik', 'kIIkIkIIk', '.kIIIIIk.', '.kBBBBBk.', 'kBYkBkYBk', '.kBBBBBk.', '.kRkRkRk.', '..kRRRk..', '...kkk...'),
    licho: bitmap('..kkkkk..', '.kIIIIIk.', 'kIwIwIwIk', 'kIIkwkIIk', 'kIwwRwwIk', 'kIIkwkIIk', '.kIIIIIk.', '.kIkIkIk.', '..kkkkk..'),
    wapierz: bitmap('k.......k', 'kRk...kRk', 'krRkkkRrk', 'krRbbbRrk', 'krbwbwbrk', 'kkkbbbkkk', '..kwkwk..', '..kkRkk..', '...kRk...'),
    utopiec: bitmap('..kkkkk..', '.kggggGk.', 'kgGGGGGgk', 'kGkwGwkGk', 'kgGGGGGgk', 'kgGkkkGgk', 'kCCkGkCCk', 'CkCCCCCkC', '.kkkkkkk.'),
    zeber: bitmap('k.kkkk...', 'khkhhhk..', 'khhhhhhk.', '.khwwhIIk', 'khhwwhIIk', 'khhhhhkkk', '.khhhkIIk', 'kkIIkkkk.', 'kIIIIk...'),
  },
  chest: bitmap('.kkkkkkk.', 'kBBBBBBBk', 'kBBBBBBBk', 'kyyyYyyyk', 'kbbbYbbbk', 'kbbbbbbbk', 'kbbbbbbbk', 'kkkkkkkkk'),
  scroll: bitmap('kkkkkkkkk', 'kIIIIIIIk', 'kkIIIIIkk', '.kIRRIIk.', '.kRIIRIk.', '.kIIRRIk.', 'kkIIIIIkk', 'kIIIIIIIk', 'kkkkkkkkk'),
  key: bitmap('.kkkkk.', 'kYYYYYk', 'kYkkkYk', 'kYYYYYk', '.kkYkk.', '..kYkk.', '..kYYYk', '..kYkk.', '..kYYYk'),
  weapon: bitmap('......kkk', '.....kwwk', '....kwwk.', 'kk.kwwk..', 'kykwwk...', '.kywk....', '.kyyk....', 'kBkkyk...', 'kk..kk...'),
  wind: bitmap('CCCCC.', '.....C', '.CCCC.', 'CCC...', '...C..'),
  heart: bitmap('.kkk.kkk.', 'kPPRkRRRk', 'kPRRRRRRk', 'kRRRRRRrk', '.kRRRRrk.', '..kRRrk..', '...krk...', '....k....'),
  portal: bitmap('..TTTTt..', '.TthhhtT.', 'Tthkkkhtt', 'ThktTthkT', 'ThkTwTkhT', 'TkhtTtkhT', 'tthkkkhtT', '.TthhhtT.', '..tTTTT..'),
  player: bitmap('....k....', '...kwk...', '...kwk...', '..kwwwk..', '..kwwwk..', '.kwwwwwk.', '.kwwkwwk.', 'kwwk.kwwk', 'kkk...kkk'),
  fallen: bitmap('.kkkkkkk.', 'kwwwwwwwk', 'kwwwwwwwk', '.kkkkkkk.'),
}

export interface MapView {
  /** Bok płytki razem z odstępem, w pikselach (parzysty). */
  cell: number
  center: Cell
  /** O tyle pikseli obraz jest odsunięty od środka. */
  shift?: readonly [number, number]
  /** Czy zaznaczyć pole aktywnego gracza. */
  spotlight?: boolean
  /** Czas w sekundach – miga nim znacznik aktywnego gracza. */
  time: number
}

/** Ponumerowane pola, z których gracz wybiera jedno. */
export interface MapChoice {
  cells: readonly Cell[]
  chosen: number
}

const inkOf = (tile: Tile, glow: Cell | null): TileColors => (tile.lit ? LIT : inGlow(glow, tile) ? GLOW : tile.windy ? WINDY : DARK)

/** Najważniejsza rzecz na płytce: potwór, skrzynia albo to, co leży na ziemi. */
function marksOf(tile: Tile, marks: MarkSet): Bitmap | null {
  if (tile.monster) return marks.monsters[tile.monster.kind]
  if (tile.chest) return marks.chest
  if (tile.items.length > 0) return tile.items.some(isWeapon) ? marks.weapon : tile.items.some(isSpell) ? marks.scroll : marks.key
  return null
}

/** Czym jest sama płytka: miejscem uzdrowienia albo teleportem. */
const placeOf = (tile: Tile, marks: MarkSet): Bitmap | null => (tile.healing ? marks.heart : tile.portal !== null ? marks.portal : null)

/** Nieodkryte przejście i zawał. */
const UNKNOWN = pack('#b48cff')
const BLOCKED = pack('#e0563a')

/** Szczeliny między płytkami: przejście je zamyka, zawał jest czerwony i kruchy, a nieznane wejście świeci fioletem. */
function drawGaps(buffer: PixelBuffer, tiles: Tiles, tile: Tile, heading: Dir, midX: number, midY: number, side: number, ink: TileColors): void {
  const middle = (side - 1) / 2
  const lane = laneOf(side)
  for (const dir of DIRS) {
    const passage = passageAt(tiles, tile, turnDir(dir, heading))
    if (passage === 'wall') continue
    const step = neighbour(ORIGIN, dir)
    const reach = passage === 'rubble' ? middle : middle + 1
    for (let across = -lane; across <= lane; across++) {
      const x = midX + step.x * reach + (step.x === 0 ? across : 0)
      const y = midY + step.y * reach + (step.y === 0 ? across : 0)
      buffer.set(x, y, passage === 'open' ? ink.seam : passage === 'rubble' ? (across % 2 ? BLOCKED : C.brownDark) : UNKNOWN)
    }
  }
}

/** Od tego boku płytka ma dość miejsca na większe znaczki. */
const ROOMY = 16

/** Mapa lochu z lotu ptaka. */
export function drawMap(buffer: PixelBuffer, state: GameState, view: MapView, choice?: MapChoice): void {
  const { cell, center, time, shift: [pushX, pushY] = [0, 0], spotlight = false } = view
  const side = cell - 1
  const middle = (side - 1) / 2
  const marks = cell >= ROOMY ? LARGE : SMALL
  const originX = Math.floor(buffer.width / 2) - middle + pushX
  const originY = Math.floor(buffer.height / 2) - middle + pushY
  const awake = portalsAwake(state.tiles)
  const moves = state.phase.name === 'prowl' ? state.phase.moves : []
  const away = new Set(moves.map(({ path }) => cellKey(path[0])))
  buffer.clear()

  const occupied = new Set(state.players.map((player) => cellKey(player.cell)))
  for (const tile of Object.values(state.tiles)) {
    const left = originX + (tile.x - center.x) * cell
    const top = originY + (tile.y - center.y) * cell
    if (left + cell < 0 || top + cell < 0 || left > buffer.width || top > buffer.height) continue
    const midX = left + middle
    const midY = top + middle
    const ink = inkOf(tile, state.glow)
    drawTile(buffer, tile, left, top, side, ink, awake)
    if (sameCell(tile, ORIGIN)) drawCircle(buffer, midX, midY, side)
    drawGaps(buffer, state.tiles, tile, 0, midX, midY, side, ink)

    // Gdy na płytce stoi gracz, znaczki ustępują mu miejsca.
    const taken = occupied.has(cellKey(tile))
    const shift = taken ? Math.round(side / 5) : 0
    const mark = marksOf(away.has(cellKey(tile)) ? { ...tile, monster: null } : tile, marks)
    const place = placeOf(tile, marks)
    if (tile.windy) drawBitmap(buffer, marks.wind, left + 2, top + 2)
    if (mark) drawCentered(buffer, mark, midX + 0.5 + shift, midY + 0.5 + shift)
    else if (place && !taken) drawCentered(buffer, place, midX + 0.5, midY + 0.5)
    if (taken && tile.healing && cell >= ROOMY) drawBitmap(buffer, SMALL.heart, left + side - 8, top + 3)
  }

  // Pasy krwi, które czuje bestia: krople płyną w stronę ofiary, a wybrany pas jest jaśniejszy i szerszy.
  const { trails, chosen } = trailsOf(state)
  const order = trails.map((_, i) => i).toSorted((a, b) => Number(a === chosen) - Number(b === chosen))
  for (const index of order) {
    const { path, victim } = trails[index]
    const bright = index === chosen || (chosen < 0 && victim !== null)
    for (let i = 0; i < (path.length - 1) * cell; i++) {
      const [a, b] = [path[Math.floor(i / cell)], path[Math.floor(i / cell) + 1]]
      const x = originX + (a.x - center.x) * cell + middle + (b.x - a.x) * (i % cell)
      const y = originY + (a.y - center.y) * cell + middle + (b.y - a.y) * (i % cell)
      const wave = (((i - time * 14) % 7) + 7) % 7
      const color = wave < 2.5 ? (bright ? C.pink : C.rose) : bright ? C.red : BLOOD_DRY
      buffer.set(x, y, color)
      if (bright && cell >= ROOMY) buffer.set(x + (a.x === b.x ? 1 : 0), y + (a.x === b.x ? 0 : 1), color)
    }
  }

  if (spotlight) {
    // Pole aktywnego gracza ma ramkę w jego kolorze, a co chwilę rozchodzi się od niego fala.
    const { cell: here } = currentPlayer(state)
    const [left, top] = [originX + (here.x - center.x) * cell, originY + (here.y - center.y) * cell]
    const wave = (time % 1.5) / 0.9
    drawOutline(buffer, left - 2, top - 2, side + 4, C.yellow)
    if (wave < 1) {
      const reach = side * 0.7 + wave * cell * 1.6
      for (let i = 0; i < 64; i++) {
        const turn = (i / 64) * Math.PI * 2
        if (hash2(i, 7) > wave) buffer.set(Math.round(left + middle + Math.cos(turn) * reach), Math.round(top + middle + Math.sin(turn) * reach), i % 2 ? C.yellow : C.white)
      }
    }
  }

  // Aktywny gracz jest zawsze na wierzchu.
  for (const index of [...otherIndexes(state), state.current]) {
    const player = state.players[index]
    if (index === state.current && time % 1.6 > 1.44) continue
    /** Kto stoi na tym samym polu, po kolei: dwoje obok siebie, a więcej osób w dwóch rzędach. */
    const group = state.players.flatMap((other, i) => (sameCell(other.cell, player.cell) ? [i] : []))
    const place = group.indexOf(index)
    const shared = group.length > 1
    const crowded = !shared && hasMark(state, player.cell)
    const shift = Math.round(side / 5)
    const offX = shared ? (place % 2 === 0 ? -shift : shift) : crowded ? -shift : 0
    const offY = group.length > 2 ? (place < 2 ? -shift : shift) : crowded ? -shift : 0
    const x = originX + (player.cell.x - center.x) * cell + middle + offX
    const y = originY + (player.cell.y - center.y) * cell + middle + offY
    const art = PLAYER_MARKS[index][cell >= ROOMY ? 'large' : 'small']
    drawCentered(buffer, player.downed ? art.fallen : art.facing[player.dir], x + 0.5, y + 0.5)
  }

  // Potwory w drodze: najpierw miga pole, z którego ruszają, a potem idą krok po kroku.
  const at = (point: Cell): readonly [number, number] => [originX + (point.x - center.x) * cell, originY + (point.y - center.y) * cell]
  const walked = Math.max(0, time * 1000 - DURATION.prowlIntro) / DURATION.prowlStep
  for (const { monster, path } of moves) {
    const last = path.length - 1
    const step = Math.min(last, Math.floor(walked))
    const next = path[Math.min(last, step + 1)]
    const t = Math.min(1, (walked - step) * 1.4)
    for (let i = 0; i < last && i <= step; i++) {
      const [left, top] = at(path[i])
      if (i < step || t > 0.5) buffer.set(Math.round(left + middle), Math.round(top + middle), C.rose)
    }
    const [left, top] = at({ x: path[step].x + (next.x - path[step].x) * t, y: path[step].y + (next.y - path[step].y) * t })
    if (walked === 0 && time % 0.3 < 0.18) drawOutline(buffer, left - 1, top - 1, side + 2, C.rose)
    drawCentered(buffer, marks.monsters[monster.kind], Math.round(left + middle) + 0.5, Math.round(top + middle) + 0.5)
  }

  choice?.cells.forEach((target, index) => {
    const left = originX + (target.x - center.x) * cell
    const top = originY + (target.y - center.y) * cell
    const chosen = index === choice.chosen
    if (chosen && time % 0.6 < 0.42) drawOutline(buffer, left - 2, top - 2, side + 4, C.yellow)
    drawNumber(buffer, index + 1, left + side + 2, top - 3, chosen ? C.black : C.white, chosen ? C.yellow : C.black)
  })
}

/** Pole mapy pod punktem (x, y) płótna. */
export function mapCellAt({ cell, center }: Omit<MapView, 'time'>, width: number, height: number, x: number, y: number): Cell {
  const middle = (cell - 2) / 2
  return {
    x: center.x + Math.floor((x - Math.floor(width / 2) + middle) / cell),
    y: center.y + Math.floor((y - Math.floor(height / 2) + middle) / cell),
  }
}

/** Gruba na dwa piksele ramka. */
function drawOutline(buffer: PixelBuffer, left: number, top: number, side: number, color: Color): void {
  for (let i = 0; i < side; i++) {
    for (const edge of [0, 1, side - 2, side - 1]) {
      buffer.set(left + i, top + edge, color)
      buffer.set(left + edge, top + i, color)
    }
  }
}

const DIGITS = ['www,w.w,w.w,w.w,www', '.w.,ww.,.w.,.w.,www', 'www,..w,www,w..,www', 'www,..w,.ww,..w,www', 'w.w,w.w,www,..w,..w', 'www,w..,www,..w,www', 'www,w..,www,w.w,www', 'www,..w,.w.,.w.,.w.', 'www,w.w,www,w.w,www', 'www,w.w,www,..w,www'].map((rows) => bitmap(...rows.split(',')))

/** Tabliczka z numerem; (right, top) to jej prawy górny róg. */
function drawNumber(buffer: PixelBuffer, value: number, right: number, top: number, ink: Color, back: Color): void {
  const digits = [...String(value)]
  const width = digits.length * 4 + 1
  for (let y = 0; y < 7; y++) for (let x = 0; x < width; x++) buffer.set(right - width + 1 + x, top + y, back)
  digits.forEach((digit, i) => drawBitmap(buffer, recolor(DIGITS[Number(digit)], () => ink), right - width + 2 + i * 4, top + 1))
}

const hasMark = (state: GameState, cell: Cell): boolean => marksOf(tileAt(state.tiles, cell)!, SMALL) !== null

/** Czerwony krąg na płytce startowej. */
function drawCircle(buffer: PixelBuffer, midX: number, midY: number, side: number): void {
  const reach = Math.round(side * 0.3)
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dx = -reach; dx <= reach; dx++) {
      if (Math.round(Math.hypot(dx, dy)) === reach) buffer.set(midX + dx, midY + dy, hash2(dx, dy) < 0.2 ? C.rose : C.red)
    }
  }
}

/** Boki płytek, między którymi przełączają się klawisze + i −. */
export const ZOOM_LEVELS = [8, 12, 16, 22] as const
export const DEFAULT_ZOOM = 1

/** Dobiera bok płytki tak, żeby cała mapa zmieściła się w okienku. Jeśli się nie da, pokazuje okolice pola `focus`. */
export function fitMap(state: GameState, width: number, height: number, focus: Cell = currentPlayer(state).cell): Omit<MapView, 'time'> {
  const all = Object.values(state.tiles)
  const minX = Math.min(...all.map((t) => t.x))
  const maxX = Math.max(...all.map((t) => t.x))
  const minY = Math.min(...all.map((t) => t.y))
  const maxY = Math.max(...all.map((t) => t.y))
  // Środek zaokrąglamy do całej płytki, stąd zapas jednej płytki.
  const cell = ZOOM_LEVELS.findLast((size) => (maxX - minX + 2) * size <= width && (maxY - minY + 2) * size <= height)
  if (!cell) {
    // Nie mieści się: okno pokazuje okolicę wybranego pola, ale nie wyjeżdża poza brzeg lochu.
    const [side] = ZOOM_LEVELS
    const within = (at: number, min: number, max: number, room: number) => {
      const half = Math.floor((room / side - 1) / 2)
      const [low, high] = [min + half - 1, max - half + 1]
      return low > high ? Math.round((min + max) / 2) : Math.max(low, Math.min(high, at))
    }
    return { cell: side, center: { x: within(focus.x, minX, maxX, width), y: within(focus.y, minY, maxY, height) } }
  }
  return { cell, center: { x: Math.round((minX + maxX) / 2), y: Math.round((minY + maxY) / 2) } }
}

const BLOOD_DRY = pack('#7c1620')
/** Biały z palety rysunków („w"). */
const WHITE = pack('#f2f6fa')

type PlayerMarks = Record<'small' | 'large', { facing: Record<Dir, Bitmap>; fallen: Bitmap }>
const PLAYER_MARKS: readonly PlayerMarks[] = PLAYER_LOOKS.map((look) => {
  const dressed = ({ player, fallen }: MarkSet) => {
    const dress = (art: Bitmap) => recolor(art, (ink) => (ink === WHITE ? look.light : ink))
    const north = dress(player)
    return { facing: { 0: north, 1: rotate(north, 1), 2: rotate(north, 2), 3: rotate(north, 3) }, fallen: dress(fallen) }
  }
  return { small: dressed(SMALL), large: dressed(LARGE) }
})

const swatch = (ink: TileColors) => (buffer: PixelBuffer) =>
  drawTile(buffer, { kind: 'chamber', exits: [false, false, false, false], portal: null }, 1, 1, buffer.width - 2, ink)
const mark = (art: Bitmap) => (buffer: PixelBuffer) => drawCentered(buffer, art, buffer.width / 2, buffer.height / 2)
const strip = (color: Color) => (buffer: PixelBuffer) => {
  for (let x = 2; x < buffer.width - 2; x++) for (let y = 4; y < 6; y++) buffer.set(x, y, color)
}

const MONSTER_MARKS: Record<MonsterKind, (buffer: PixelBuffer) => void> = {
  rat: mark(LARGE.monsters.rat),
  keeper: mark(LARGE.monsters.keeper),
  swordsman: mark(LARGE.monsters.swordsman),
  axeman: mark(LARGE.monsters.axeman),
  bies: mark(LARGE.monsters.bies),
  licho: mark(LARGE.monsters.licho),
  wapierz: mark(LARGE.monsters.wapierz),
  utopiec: mark(LARGE.monsters.utopiec),
  zeber: mark(LARGE.monsters.zeber),
}

/** Znaczek potwora do list obok mapy. */
export const monsterMark = (kind: MonsterKind): ((buffer: PixelBuffer) => void) => MONSTER_MARKS[kind]

/** Znaczek gracza do list i paneli. */
export const playerMark = (index: number): ((buffer: PixelBuffer) => void) => mark(PLAYER_MARKS[index].large.facing[0])

/** Objaśnienie znaków na mapie. */
export const LEGEND: readonly { name: string; draw: (buffer: PixelBuffer) => void }[] = [
  { name: 'szczur', draw: monsterMark('rat') },
  { name: 'klucznik', draw: monsterMark('keeper') },
  { name: 'szkielet', draw: monsterMark('swordsman') },
  { name: 'topornik', draw: monsterMark('axeman') },
  { name: 'bies', draw: monsterMark('bies') },
  { name: 'licho', draw: monsterMark('licho') },
  { name: 'wąpierz', draw: monsterMark('wapierz') },
  { name: 'utopiec', draw: monsterMark('utopiec') },
  { name: 'Zeber', draw: monsterMark('zeber') },
  { name: 'skrzynia', draw: mark(LARGE.chest) },
  { name: 'klucz', draw: mark(LARGE.key) },
  { name: 'broń', draw: mark(LARGE.weapon) },
  { name: 'zaklęcie', draw: mark(LARGE.scroll) },
  { name: 'uzdrowienie', draw: mark(LARGE.heart) },
  { name: 'teleport', draw: mark(LARGE.portal) },
  { name: 'światło', draw: swatch(LIT) },
  { name: 'czary', draw: swatch(GLOW) },
  { name: 'ciemność', draw: swatch(DARK) },
  { name: 'wiatr', draw: swatch(WINDY) },
  { name: 'nieodkryte', draw: strip(UNKNOWN) },
  { name: 'zawał', draw: strip(BLOCKED) },
]

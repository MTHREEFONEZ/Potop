import { GLOW_REACH, PORTALS, SPRINGS, TILE_LIMITS } from './config.ts'
import { pickWeighted, type Roll } from './rng.ts'
import type { Card, Cell, Dir, Exits, Placement, Tile, TileForm, Tiles, TileSpec } from './types.ts'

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

interface FormRules {
  /** Wyjścia przed obrotem i ślepa ściana, w której mieści się teleport. */
  exits: Exits
  blind: Dir | null
  /** Jak często wypada ten kształt. */
  weight: number
}

const FORMS: Record<TileForm, FormRules> = {
  straight: { exits: [true, false, true, false], blind: 1, weight: 3 },
  corner: { exits: [true, true, false, false], blind: 2, weight: 4 },
  fork: { exits: [true, true, false, true], blind: 2, weight: 2 },
  cross: { exits: [true, true, true, true], blind: null, weight: 2 },
}

/** Ile razy większy od zwykłego jest loch; pamięta to płytka startowa. */
const scaleOf = (tiles: Tiles): number => tiles['0,0']?.scale ?? 1
/** Tyle płytek gracze mogą odkryć; startowa leży od początku i się nie liczy. */
export const mapSize = (scale: number): number => (TILE_LIMITS.corridor + TILE_LIMITS.chamber) * scale
export const mapSizeOf = (tiles: Tiles): number => mapSize(scaleOf(tiles))
export const discovered = (tiles: Tiles): number => Object.keys(tiles).length - 1

/** Czy cały loch jest już odkryty. Widok pyta o to w każdej klatce, więc wynik się pamięta. */
const complete = new WeakMap<Tiles, boolean>()
function isComplete(tiles: Tiles): boolean {
  let known = complete.get(tiles)
  if (known === undefined) complete.set(tiles, (known = discovered(tiles) >= mapSizeOf(tiles)))
  return known
}

/** Cztery stosy płytek. Komnaty ze źródłem i z teleportem są spokojne, a w zwykłej zawsze coś czeka. */
type Pile = 'corridor' | 'spring' | 'portal' | 'chamber'

/** Ile płytek zostało na każdym stosie. */
function pilesOf(tiles: Tiles): Record<Pile, number> {
  const scale = scaleOf(tiles)
  const left = { corridor: (TILE_LIMITS.corridor - SPRINGS - PORTALS) * scale, spring: SPRINGS * scale, portal: PORTALS * scale, chamber: TILE_LIMITS.chamber * scale }
  for (const tile of Object.values(tiles)) if (tile.x !== 0 || tile.y !== 0) left[tile.healing ? 'spring' : tile.portal !== null ? 'portal' : tile.kind]--
  return left
}

/** Wszystkie płytki, jakie mogą wypaść: z którego stosu i jak często na tle innych z tego samego stosu. */
const DECK: readonly { spec: TileSpec; pile: Pile; weight: number }[] = (Object.keys(FORMS) as TileForm[]).flatMap((form) => {
  const { weight, blind } = FORMS[form]
  return [
    { spec: { kind: 'corridor', form, wonder: null }, pile: 'corridor', weight },
    { spec: { kind: 'chamber', form, wonder: 'spring' }, pile: 'spring', weight },
    { spec: { kind: 'chamber', form, wonder: 'portal' }, pile: 'portal', weight: blind === null ? 0 : weight },
    { spec: { kind: 'chamber', form, wonder: null }, pile: 'chamber', weight },
  ]
})

/**
 * Co widać w danym kierunku:
 * wall – ściana, dark – nieodkryta ciemność, open – przejście, rubble – wyjście
 * zawalone, bo sąsiednia płytka nie ma z tej strony otworu, zasypał ją Wernyhora albo cały loch jest już odkryty.
 */
export type Passage = 'wall' | 'dark' | 'open' | 'rubble'

export function passageAt(tiles: Tiles, cell: Cell, dir: Dir): Passage {
  const tile = tileAt(tiles, cell)
  if (!tile?.exits[dir]) return 'wall'
  const next = tileAt(tiles, neighbour(cell, dir))
  if (!next) return isComplete(tiles) ? 'rubble' : 'dark'
  return next.exits[turnDir(dir, 2)] && !next.rubble && !tile.rubble ? 'open' : 'rubble'
}

/** Czy to zawał, przez który da się przebić: leży za nim odkryte pole, a po drugiej stronie muru nie ma teleportu. */
export const canDig = (tiles: Tiles, cell: Cell, dir: Dir): boolean => {
  const next = tileAt(tiles, neighbour(cell, dir))
  return next !== undefined && next.portal !== turnDir(dir, 2) && passageAt(tiles, cell, dir) === 'rubble'
}

/** Zawał przebity: gruz znika, a w murze sąsiedniego pola, jeśli nie miało tu wyjścia, zostaje wybite przejście. */
export function dugOut(tiles: Tiles, cell: Cell, dir: Dir): Tiles {
  const back = turnDir(dir, 2)
  const [here, there] = [tileAt(tiles, cell)!, tileAt(tiles, neighbour(cell, dir))!]
  const opened = there.exits.map((open, side) => open || side === back) as unknown as Exits
  return { ...tiles, [cellKey(here)]: { ...here, rubble: undefined }, [cellKey(there)]: { ...there, rubble: undefined, exits: opened } }
}

/** Czy przez tę ścianę albo zawał przejdzie duch: po drugiej stronie musi leżeć odkryta płytka. */
export function isBreach(tiles: Tiles, cell: Cell, dir: Dir): boolean {
  const passage = passageAt(tiles, cell, dir)
  if (passage !== 'wall' && passage !== 'rubble') return false
  return tileAt(tiles, cell)?.portal !== dir && tileAt(tiles, neighbour(cell, dir)) !== undefined
}

/**
 * Jak płytka łączy się z sąsiednim polem: road – droga w nieznane, link – przejście
 * do odkrytej płytki, blocked – wyjście, które z jednej strony trafia w ścianę.
 */
export type Join = 'road' | 'link' | 'blocked' | 'wall'

export function joinAt(tiles: Tiles, cell: Cell, dir: Dir): Join {
  const passage = passageAt(tiles, cell, dir)
  if (passage !== 'wall') return ({ dark: 'road', open: 'link', rubble: 'blocked' } as const)[passage]
  return passageAt(tiles, neighbour(cell, dir), turnDir(dir, 2)) === 'rubble' ? 'blocked' : 'wall'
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

/**
 * Ustawienia płytki, do których da się wejść, idąc w kierunku `heading`; każde
 * następne jest obrócone w prawo. Takie, które zamknęłyby cały loch, odpadają.
 */
export function placementsOf(spec: TileSpec, tiles: Tiles, target: Cell, heading: Dir): Placement[] {
  const { exits: base, blind } = FORMS[spec.form]
  const out: Placement[] = []
  for (const quarters of DIRS) {
    const at = (dir: Dir) => base[turnDir(dir, -quarters)]
    const exits: Exits = [at(0), at(1), at(2), at(3)]
    const portal = spec.wonder === 'portal' ? turnDir(blind!, quarters) : null
    const known = out.some((other) => other.portal === portal && DIRS.every((dir) => other.exits[dir] === exits[dir]))
    if (exits[turnDir(heading, 2)] && !known && keepsDungeonOpen(tiles, target, exits)) out.push({ exits, portal })
  }
  return out
}

const CROSSING: TileSpec = { kind: 'corridor', form: 'cross', wonder: null }

/**
 * Losuje `count` różnych płytek, które da się położyć na polu `target`, razem ze wszystkimi ustawieniami.
 * Im więcej płytek zostało na stosie, tym częściej coś z niego wypada. Skrzyżowanie pasuje zawsze,
 * a gdy na stosach zostały same teleporty, które nie pasują nigdzie, kładzie się zwykłe skrzyżowanie korytarzy.
 */
export function drawTiles(tiles: Tiles, target: Cell, heading: Dir, count: number, rng: number): Roll<Card[]> {
  const piles = pilesOf(tiles)
  let deck = DECK.map(({ spec, pile, weight }) => ({ spec, weight: weight * piles[pile], options: placementsOf(spec, tiles, target, heading) })).filter(
    ({ weight, options }) => weight > 0 && options.length > 0,
  )
  if (deck.length === 0) return { value: [{ spec: CROSSING, options: placementsOf(CROSSING, tiles, target, heading) }], rng }
  const cards: Card[] = []
  while (cards.length < count && deck.length > 0) {
    const drawn = pickWeighted(rng, deck, ({ weight }) => weight)
    const { spec, options } = drawn.value
    cards.push({ spec, options })
    rng = drawn.rng
    deck = deck.filter((card) => card.spec !== spec)
  }
  return { value: cards, rng }
}

/** Płytki z teleportem, w kolejności odkrywania. */
export const portalsOf = (tiles: Tiles): Tile[] => Object.values(tiles).filter((tile) => tile.portal !== null)

/** Teleport działa dopiero, gdy ma dokąd prowadzić. */
export const portalsAwake = (tiles: Tiles): boolean => portalsOf(tiles).length > 1

/** Czy pole jest w zasięgu światła, które Szamanka wzbudziła na polu `glow`. */
export const inGlow = (glow: Cell | null, { x, y }: Cell): boolean =>
  glow !== null && Math.max(Math.abs(x - glow.x), Math.abs(y - glow.y)) <= GLOW_REACH

/** Ile płytek (idąc przejściami) dzieli pole od najbliższego światła; 0 = pole jest oświetlone. */
export function distanceToLight(tiles: Tiles, from: Cell, glow: Cell | null): number {
  const steps = new Map<string, number>([[cellKey(from), 0]])
  const queue: Cell[] = [from]
  for (const cell of queue) {
    const step = steps.get(cellKey(cell))!
    if (tileAt(tiles, cell)?.lit || inGlow(glow, cell)) return step
    for (const dir of DIRS) {
      const next = neighbour(cell, dir)
      if (steps.has(cellKey(next)) || passageAt(tiles, cell, dir) !== 'open') continue
      steps.set(cellKey(next), step + 1)
      queue.push(next)
    }
  }
  return steps.size
}

/**
 * Drogi, którymi niespokojny potwór może pójść z pola `from`: najwyżej `most` kroków, bez zawracania,
 * tylko po odkrytych korytarzach bez pochodni i innego potwora. Pole ze stojącym
 * graczem kończy drogę (będzie walka), a przez pole z leżącym można tylko przejść. Może też wejść w gruz
 * Wernyhory: rozwala go, ale dalej tej nocy już nie pójdzie.
 */
export function prowlPaths(tiles: Tiles, from: Cell, most: number, standing: ReadonlySet<string>, lying: ReadonlySet<string>): Cell[][] {
  const out: Cell[][] = []
  const walk = (path: readonly Cell[]) => {
    const here = path[path.length - 1]
    for (const dir of DIRS) {
      const next = neighbour(here, dir)
      if (!breaksInto(tiles, here, dir) || path.some((cell) => sameCell(cell, next))) continue
      const tile = tileAt(tiles, next)!
      if (tile.kind !== 'corridor' || tile.lit || tile.monster) continue
      const longer = [...path, next]
      const key = cellKey(next)
      if (!lying.has(key)) out.push(longer)
      if (!standing.has(key) && !tile.rubble && longer.length <= most) walk(longer)
    }
  }
  walk([{ x: from.x, y: from.y }])
  return out
}

/**
 * Droga potwora żądnego krwi: najwyżej `most` kroków ku najbliższemu stojącemu graczowi, także przez światło.
 * Gruz Wernyhory rozwala, ale na nim kończy drogę. Innych potworów nie wyminie, więc gdy zagrodzą mu drogę, podchodzi tak blisko, jak się da. Zatrzymuje się na polu
 * gracza albo na zwykłym: nie na skrzyni, na źródle ani na kimś, kto leży. Null – nie ma kogo gonić albo bliżej się nie da.
 */
export function huntPath(tiles: Tiles, from: Cell, most: number, standing: ReadonlySet<string>, lying: ReadonlySet<string>): Cell[] | null {
  const spread = (starts: readonly Cell[], enters: (tile: Tile) => boolean, halts: boolean) => {
    const routes = new Map<string, Cell[]>(starts.map((cell) => [cellKey(cell), [cell]]))
    for (const route of routes.values()) {
      const here = route[route.length - 1]
      if (halts && route.length > 1 && tileAt(tiles, here)!.rubble) continue
      for (const dir of DIRS) {
        const next = neighbour(here, dir)
        if (routes.has(cellKey(next)) || !breaksInto(tiles, here, dir) || !enters(tileAt(tiles, next)!)) continue
        routes.set(cellKey(next), [...route, next])
      }
    }
    return routes
  }
  const prey = Object.values(tiles).filter((tile) => standing.has(cellKey(tile)))
  const away = new Map([...spread(prey, () => true, false)].map(([key, route]) => [key, route.length - 1]))
  let best: { path: Cell[]; left: number } | null = null
  const here = away.get(cellKey(from))
  if (here === undefined || here === 0) return null
  for (const [key, path] of spread([{ x: from.x, y: from.y }], (tile) => !tile.monster && tile.visited, true)) {
    const { chest, healing } = tiles[key]
    const left = away.get(key)!
    if (path.length < 2 || path.length - 1 > most || left >= (best?.left ?? here)) continue
    if (left === 0 || (!chest && !healing && !lying.has(key))) best = { path, left }
  }
  return best?.path.map(({ x, y }) => ({ x, y })) ?? null
}

/** Czy z pola `cell` da się w `steps` krokach wyczołgać tam, gdzie nie ma potwora? */
export const canCrawlOut = (tiles: Tiles, cell: Cell, steps: number): boolean =>
  !tileAt(tiles, cell)!.monster ||
  (steps > 0 && DIRS.some((dir) => passageAt(tiles, cell, dir) === 'open' && canCrawlOut(tiles, neighbour(cell, dir), steps - 1)))

/**
 * Najkrótsza droga po otwartych przejściach z pola `from` na najbliższe pole, które spełnia warunek.
 * Z równie krótkich wygrywa ta, która zaczyna się w kierunku `preferred`. Gdy takiego pola nie ma – samo `from`.
 * `squeezes` – droga może też prowadzić szczelinami przez zasypane pola.
 */
function pathWhere(tiles: Tiles, from: Cell, preferred: Dir, wanted: (tile: Tile) => boolean, enters: (tile: Tile) => boolean = () => true, squeezes = false): Cell[] {
  const order = [preferred, ...DIRS.filter((dir) => dir !== preferred)]
  const cameFrom = new Map<string, Cell | null>([[cellKey(from), null]])
  const queue: Cell[] = [from]
  for (const cell of queue) {
    if (wanted(tileAt(tiles, cell)!)) {
      const path = [cell]
      for (let prev = cameFrom.get(cellKey(cell)); prev; prev = cameFrom.get(cellKey(prev))) path.unshift(prev)
      return path
    }
    for (const dir of order) {
      const next = neighbour(cell, dir)
      if (!(passageAt(tiles, cell, dir) === 'open' || (squeezes && isCrack(tiles, cell, dir))) || cameFrom.has(cellKey(next)) || !enters(tileAt(tiles, next)!)) continue
      cameFrom.set(cellKey(next), cell)
      queue.push(next)
    }
  }
  return [from]
}

/** Przejście zawalone tylko dlatego, że któreś z dwóch pól zasypał Wernyhora: coś małego albo ktoś zrozpaczony się przeciśnie. */
const isCrack = (tiles: Tiles, cell: Cell, dir: Dir): boolean => {
  const [tile, next] = [tileAt(tiles, cell), tileAt(tiles, neighbour(cell, dir))]
  return !!tile?.exits[dir] && !!next?.exits[turnDir(dir, 2)] && !!(tile.rubble || next.rubble)
}

/** Czy potwór przejdzie tędy sam albo rozwalając gruz Wernyhory. */
const breaksInto = (tiles: Tiles, cell: Cell, dir: Dir): boolean => passageAt(tiles, cell, dir) === 'open' || isCrack(tiles, cell, dir)

/** Droga wolnymi przejściami, a gdy wszystkie są zasypane – szczelinami w gruzie. */
function wayWhere(tiles: Tiles, from: Cell, preferred: Dir, wanted: (tile: Tile) => boolean): Cell[] {
  const clear = pathWhere(tiles, from, preferred, wanted)
  return clear.length > 1 || wanted(tileAt(tiles, from)!) ? clear : pathWhere(tiles, from, preferred, wanted, undefined, true)
}

/** Droga ucieczki: na najbliższe inne pole bez potwora. */
export const pathToSafety = (tiles: Tiles, from: Cell, preferred: Dir): Cell[] =>
  wayWhere(tiles, from, preferred, (tile) => !tile.monster && !tile.rubble && !sameCell(tile, from))

/**
 * Dokąd ucieka ktoś spod walącego się stropu na polu `from`: na najbliższe puste pole, najlepiej z dala od tego,
 * kto je zasypuje (`rider`). Na jego pole trafia tylko wtedy, gdy nie ma żadnego innego.
 */
export function escapePath(tiles: Tiles, from: Cell, rider: Cell, taken: ReadonlySet<string>): Cell[] {
  const free = (tile: Tile) => !tile.monster && !tile.rubble && tile.visited && !taken.has(cellKey(tile)) && !sameCell(tile, from) && !sameCell(tile, rider)
  const aside = pathWhere(tiles, from, 0, free, (tile) => !sameCell(tile, rider))
  if (aside.length > 1) return aside
  const past = pathWhere(tiles, from, 0, free)
  return past.length > 1 ? past : pathBetween(tiles, from, rider)
}

/** Droga do najbliższego źródła uzdrowienia albo do kręgu na starcie. */
export const pathToHealing = (tiles: Tiles, from: Cell, preferred: Dir): Cell[] => wayWhere(tiles, from, preferred, (tile) => tile.healing)

/** Bieg bestii do ofiary na polu `to`: potwory po drodze omija, a przeskakuje nad nimi tylko wtedy, gdy inaczej się nie da. */
export function pouncePath(tiles: Tiles, from: Cell, to: Cell, preferred: Dir): Cell[] {
  const wanted = (tile: Tile) => sameCell(tile, to)
  const around = pathWhere(tiles, from, preferred, wanted, (tile) => !tile.monster || wanted(tile))
  return around.length > 1 ? around : pathWhere(tiles, from, preferred, wanted)
}

/** Najkrótsza droga między polami; skrzydłom potwory nie przeszkadzają. */
export const pathBetween = (tiles: Tiles, from: Cell, to: Cell): Cell[] => wayWhere(tiles, from, 0, (tile) => sameCell(tile, to))

/** Ile płytek, idąc przejściami, dzieli dwa pola. */
export const stepsBetween = (tiles: Tiles, from: Cell, to: Cell): number => pathBetween(tiles, from, to).length - 1

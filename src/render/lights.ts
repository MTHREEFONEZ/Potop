import { cellKey, passageAt, DIRS, tileAt } from '../game/dungeon.ts'
import type { Cell, Tiles } from '../game/types.ts'
import { geometryOf, type Torch } from './geometry.ts'

/** Punktowe źródło światła. */
export interface Light {
  x: number
  y: number
  h: number
  power: number
  /** Kwadrat promienia, w którym światło jest jeszcze pełne; dalej słabnie z kwadratem odległości. */
  core: number
  /** Dalej niż tyle światło nie dociera. */
  reach: number
  /** Skąd widać płomień; null = zewsząd (świeca przy oku nie rzuca widocznych cieni). */
  shadows: ShadowMap | null
  /** Barwa: 1 to ciepły ogień, 0 – biel, a −1 – zimny blask teleportu. */
  warmth: number
}

/**
 * Cień wokół płomienia: dla każdego kierunku odległość do najbliższego muru.
 * Punkt leży w cieniu, gdy jest dalej niż ten mur.
 */
export type ShadowMap = Float32Array

/** Na tyle kierunków dzielimy pełny obrót wokół płomienia. */
export const SHADOW_BINS = 1024
/** O tyle murów nie widać: światło kończy się dużo wcześniej. */
const FAR = 99

const binOf = (dx: number, dy: number): number => (Math.atan2(dy, dx) / (Math.PI * 2) + 0.5) * SHADOW_BINS

function trace(tiles: Tiles, around: Cell, x: number, y: number): ShadowMap {
  const map = new Float32Array(SHADOW_BINS).fill(FAR)
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const tile = tileAt(tiles, { x: around.x + dx, y: around.y + dy })
      if (!tile) continue
      for (const wall of geometryOf(tiles, tile).walls) {
        const ax = wall.ax - x
        const ay = wall.ay - y
        const ex = wall.bx - wall.ax
        const ey = wall.by - wall.ay
        const from = binOf(ax, ay)
        let sweep = binOf(wall.bx - x, wall.by - y) - from
        if (sweep > SHADOW_BINS / 2) sweep -= SHADOW_BINS
        else if (sweep < -SHADOW_BINS / 2) sweep += SHADOW_BINS
        const first = Math.ceil(Math.min(from, from + sweep) - 0.5)
        const last = Math.floor(Math.max(from, from + sweep) - 0.5)
        for (let bin = first; bin <= last; bin++) {
          const angle = ((bin + 0.5) / SHADOW_BINS - 0.5) * Math.PI * 2
          const reach = (ax * ey - ay * ex) / (Math.cos(angle) * ey - Math.sin(angle) * ex)
          const slot = bin & (SHADOW_BINS - 1)
          if (reach > 0 && reach < map[slot]) map[slot] = reach
        }
      }
    }
  }
  return map
}

/** Ile światła dociera do punktu odległego o (dx, dy) od płomienia, z miękkim brzegiem cienia. */
export function shadowAt(map: ShadowMap, dx: number, dy: number): number {
  const away = Math.sqrt(dx * dx + dy * dy) - 0.012
  const bin = Math.floor(binOf(dx, dy))
  let seen = 0
  for (let tap = -6; tap <= 6; tap += 3) if (map[(bin + tap) & (SHADOW_BINS - 1)] >= away) seen++
  return seen / 5
}

const cache = new Map<string, { signature: string; map: ShadowMap }>()
let signedTiles: Tiles | null = null
const signatures = new Map<string, string>()

/** Opis najbliższej okolicy: cienie liczymy od nowa dopiero, gdy się zmieni. */
function signatureOf(tiles: Tiles, cell: Cell): string {
  if (tiles !== signedTiles) {
    signedTiles = tiles
    signatures.clear()
  }
  const key = cellKey(cell)
  let signature = signatures.get(key)
  if (signature === undefined) {
    signature = ''
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const near = { x: cell.x + dx, y: cell.y + dy }
        const tile = tileAt(tiles, near)
        signature += tile ? tile.kind[1] + DIRS.map((dir) => (tile.portal === dir ? 'p' : passageAt(tiles, near, dir)[0])).join('') : '-'
      }
    }
    signatures.set(key, signature)
  }
  return signature
}

export function shadowsFrom(tiles: Tiles, cell: Cell, x: number, y: number): ShadowMap {
  const signature = signatureOf(tiles, cell)
  const key = `${x.toFixed(3)},${y.toFixed(3)}`
  const known = cache.get(key)
  if (known?.signature === signature) return known.map
  const map = trace(tiles, cell, x, y)
  // Świeca w ruchu zostawia po sobie dużo cieni; te potrzebne i tak zaraz policzymy od nowa.
  if (cache.size > 900) cache.clear()
  cache.set(key, { signature, map })
  return map
}

/** Punkt, z którego naprawdę świeci pochodnia: środek płomienia odsunięty od ściany. */
export const flameOf = (torch: Torch): { x: number; y: number; h: number } => ({
  x: torch.x + torch.nx * 0.07,
  y: torch.y + torch.ny * 0.07,
  h: torch.height + 0.13,
})

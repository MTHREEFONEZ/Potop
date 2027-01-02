import { BOSS_AFTER, CHESTS, MONSTERS, SIZES, TILE_LIMITS } from './config.ts'
import { discovered, mapSizeOf } from './dungeon.ts'
import type { DungeonSize, Encounter, GameState, MonsterKind } from './types.ts'

// Komnaty to talia: na całą mapę przypada stała liczba skrzyń i każdego potwora, a los decyduje tylko o kolejności.

/**
 * Ile czego czeka w całym lochu. Miejsca po odznaczonych potworach po równo zajmują pozostali wojownicy;
 * kluczników i skrzyń wtedy nie przybywa, żeby kluczy było dalej tyle, ile zamków. Boss zawsze jest jeden.
 */
export function encountersOf(monsters: readonly MonsterKind[], size: DungeonSize = 'normal'): Map<Encounter, number> {
  const scale = SIZES[size]
  const counts = new Map<Encounter, number>([['chest', CHESTS * scale], ...monsters.map((kind) => [kind, MONSTERS[kind].count * (MONSTERS[kind].boss ? 1 : scale)] as const)])
  const fighters = monsters.filter((kind) => kind !== 'keeper' && !MONSTERS[kind].boss)
  const fillers: readonly Encounter[] = fighters.length > 0 ? fighters : ['chest', ...monsters.filter((kind) => !MONSTERS[kind].boss)]
  const missing = TILE_LIMITS.chamber * scale - [...counts.values()].reduce((sum, count) => sum + count, 0)
  for (let i = 0; i < missing; i++) {
    const filler = fillers[i % fillers.length]
    counts.set(filler, counts.get(filler)! + 1)
  }
  return counts
}

/** Co jeszcze czeka w nieodkrytych komnatach. */
export const encountersLeft = ({ world, met }: GameState): { what: Encounter; left: number }[] =>
  [...encountersOf(world.monsters, world.size)].map(([what, count]) => ({ what, left: count - (met[what] ?? 0) })).filter(({ left }) => left > 0)

/**
 * Co może czekać w komnacie, do której ktoś właśnie wchodzi: w pierwszej połowie lochu nigdy boss.
 * Wyjątek: gdyby poza nim nic już nie zostało, komnata nie może być pusta.
 */
export function encountersNow(state: GameState): { what: Encounter; left: number }[] {
  const left = encountersLeft(state)
  if (discovered(state.tiles) > mapSizeOf(state.tiles) * BOSS_AFTER) return left
  const others = left.filter(({ what }) => what === 'chest' || !MONSTERS[what].boss)
  return others.length > 0 ? others : left
}

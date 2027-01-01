import { CHESTS, MONSTERS, TILE_LIMITS } from './config.ts'
import type { Encounter, GameState, MonsterKind } from './types.ts'

// Komnaty to talia: na całą mapę przypada stała liczba skrzyń i każdego potwora, a los decyduje tylko o kolejności.

/**
 * Ile czego czeka w całym lochu. Miejsca po odznaczonych potworach po równo zajmują pozostali wojownicy;
 * kluczników i skrzyń wtedy nie przybywa, żeby kluczy było dalej tyle, ile zamków. Boss zawsze jest jeden.
 */
export function encountersOf(monsters: readonly MonsterKind[]): Map<Encounter, number> {
  const counts = new Map<Encounter, number>([['chest', CHESTS], ...monsters.map((kind) => [kind, MONSTERS[kind].count] as const)])
  const fighters = monsters.filter((kind) => kind !== 'keeper' && !MONSTERS[kind].boss)
  const fillers: readonly Encounter[] = fighters.length > 0 ? fighters : ['chest', ...monsters.filter((kind) => !MONSTERS[kind].boss)]
  const missing = TILE_LIMITS.chamber - [...counts.values()].reduce((sum, count) => sum + count, 0)
  for (let i = 0; i < missing; i++) {
    const filler = fillers[i % fillers.length]
    counts.set(filler, counts.get(filler)! + 1)
  }
  return counts
}

/** Co jeszcze czeka w nieodkrytych komnatach. */
export const encountersLeft = ({ world, met }: GameState): { what: Encounter; left: number }[] =>
  [...encountersOf(world.monsters)].map(([what, count]) => ({ what, left: count - (met[what] ?? 0) })).filter(({ left }) => left > 0)

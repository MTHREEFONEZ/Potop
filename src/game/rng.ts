// Generator liczb losowych, którego stan trzymamy w stanie gry. Dzięki temu
// reduktor jest czysty, a ta sama wartość ?seed= daje zawsze tę samą partię.

export interface Roll<T> {
  value: T
  rng: number
}

/** Liczba z przedziału [0, 1) – algorytm mulberry32. */
export function random(rng: number): Roll<number> {
  const next = (rng + 0x6d2b79f5) | 0
  let t = next
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return { value: ((t ^ (t >>> 14)) >>> 0) / 4294967296, rng: next }
}

export function randomInt(rng: number, min: number, max: number): Roll<number> {
  const r = random(rng)
  return { value: min + Math.floor(r.value * (max - min + 1)), rng: r.rng }
}

export function pick<T>(rng: number, items: readonly T[]): Roll<T> {
  const r = randomInt(rng, 0, items.length - 1)
  return { value: items[r.value], rng: r.rng }
}

/** Losuje element z listy; im większa waga, tym częściej wypada. */
export function pickWeighted<T>(rng: number, items: readonly T[], weightOf: (item: T) => number): Roll<T> {
  const r = random(rng)
  let left = r.value * items.reduce((sum, item) => sum + weightOf(item), 0)
  const value = items.find((item) => (left -= weightOf(item)) < 0) ?? items[items.length - 1]
  return { value, rng: r.rng }
}

export function chance(rng: number, probability: number): Roll<boolean> {
  const r = random(rng)
  return { value: r.value < probability, rng: r.rng }
}

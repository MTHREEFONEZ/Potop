import type { SpellKind } from './types.ts'

// Znaki zaklęć i ocena tego, jak dokładnie gracz je narysował.

export type Point = readonly [x: number, y: number]

/**
 * Znak to jedna linia, rysowana od pierwszego punktu do ostatniego. Szerokość ma zawsze
 * 100 jednostek, a oś y idzie w dół, jak na ekranie. Nowe zaklęcie to nowy wpis tutaj i w `SPELLS`.
 */
const SIGILS: Record<SpellKind, readonly Point[]> = {
  // Kosa: trzonek, ostrze zakręcone w prawo i spirala zwinięta do środka.
  pain: [
    [0, 76], [1.7, 71], [6, 62.5], [10.6, 53.7], [15.6, 44.2], [19, 34.2], [23.3, 23], [27.5, 12.9], [29.2, 8.2], [28.8, 4.2],
    [33.4, 2.3], [40.6, 1], [48.2, 0], [59.2, 0], [69.8, 3.4], [78.6, 7], [85.6, 12.9], [91.3, 20.5], [95.6, 29.4], [100, 40.6],
    [93, 33.2], [85.8, 27.3], [77.2, 21.6], [67.7, 16], [53.7, 12.5], [41.6, 12.5], [37, 15], [33.4, 21], [30.2, 29.4], [28.8, 34],
    [28.5, 46.3], [30.2, 52.6], [33.8, 58.4], [39.1, 63.2], [46.1, 66.4], [52.9, 67.7], [58.1, 67.4], [65.5, 65.8], [71.2, 63.6], [76.1, 60],
    [79.7, 55.2], [81.2, 46.3], [80.3, 39.5], [78.2, 33.2], [74, 27.3], [67.7, 22], [62.4, 19], [50.3, 19], [43.3, 21.6], [38.1, 25.6],
    [34.9, 29.4], [32.8, 33], [32.8, 37.4], [34, 41],
  ],
}

/** Ta sama linia, ale z punktami co `step` jednostek. Drżenie ręki mniejsze niż krok się wygładza. */
export function resample(line: readonly Point[], step: number): Point[] {
  if (line.length === 0) return []
  let last = line[0]
  const out: Point[] = [last]
  for (const [x, y] of line) {
    for (let left = Math.hypot(x - last[0], y - last[1]); left >= step; left = Math.hypot(x - last[0], y - last[1])) {
      last = [last[0] + ((x - last[0]) * step) / left, last[1] + ((y - last[1]) * step) / left]
      out.push(last)
    }
  }
  return out
}

/** Gęsta linia znaku, do rysowania. */
export const SIGIL_LINES: Record<SpellKind, readonly Point[]> = { pain: resample(SIGILS.pain, 1) }

/** Co tyle jednostek porównujemy obie linie i o tyle rysunek może się rozminąć ze znakiem. */
const STEP = 2.5
const TOLERANCE = 6

/**
 * Jaka część rysunku pokrywa się ze znakiem (0–1). Punkty muszą się zgadzać po kolei,
 * od startu do końca, więc nie pomoże ani rysowanie od tyłu, ani zamazanie całej kartki:
 * każda zbędna kreska obniża wynik tak samo jak brakująca.
 */
export function accuracyOf(kind: SpellKind, stroke: readonly Point[]): number {
  const wanted = resample(SIGILS[kind], STEP)
  const drawn = resample(stroke, STEP)
  // Aż tak długa bazgranina i tak nie ma szans, więc nie ma po co jej liczyć.
  if (drawn.length < 2 || drawn.length > wanted.length * 4) return 0
  // Najdłuższy wspólny podciąg: `best[j]` to wynik dla pierwszych j punktów rysunku.
  let best = new Uint16Array(drawn.length + 1)
  for (const [x, y] of wanted) {
    const next = new Uint16Array(drawn.length + 1)
    drawn.forEach(([dx, dy], j) => {
      const near = Math.hypot(dx - x, dy - y) <= TOLERANCE
      next[j + 1] = near ? best[j] + 1 : Math.max(best[j + 1], next[j])
    })
    best = next
  }
  return best[drawn.length] / Math.max(wanted.length, drawn.length)
}

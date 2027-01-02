import { SPELL_ACCURACY, SPELL_FINISH } from './config.ts'
import type { SigilKind } from './types.ts'

// Znaki zaklęć i ocena tego, jak dokładnie gracz je narysował.

export type Point = readonly [x: number, y: number]

/** Zaokrągla łamaną: ścina jej rogi, a początek i koniec zostawia na miejscu. */
const rounded = (line: readonly Point[]): Point[] => [
  line[0],
  ...line.slice(1).flatMap(([bx, by], i): Point[] => {
    const [ax, ay] = line[i]
    return [
      [ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25],
      [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75],
    ]
  }),
  line[line.length - 1],
]

/** Rozbrojenie z broni i ze zwojów to ten sam znak: dłoń, która wypuszcza ostrze. */
const DISARM = rounded([
    [13.2, 48.2], [21.2, 39.3], [27.1, 31.1], [30.1, 27.8], [22.4, 24.7], [15.3, 18.1], [12, 10.4], [30.6, 17.6], [51.8, 35.8], [25.9, 14.6], [20.5, 4], [21.2, 1.4], [28.2, 1.9], [36.5, 5.9],
    [43.5, 14.6], [48.2, 25.2], [54.6, 36], [58.8, 32.2], [62.8, 31.8], [62.6, 35.1], [51.3, 41.6], [54.6, 43.1], [62.4, 50.6], [61.2, 54.6], [54.1, 62.4], [42.6, 72.2], [45.2, 76], [50.6, 76],
    [56.5, 72.2], [70.6, 54.6], [88, 29.4], [85.9, 21.6], [78.8, 11.1], [68.2, 2.8], [59.3, 0], [54.1, 2.8], [44.7, 10.4],
])

/**
 * Znak to jedna linia, rysowana bez odrywania ręki od pierwszego punktu do ostatniego. Mieści się
 * w polu 100 na 76 jednostek, a oś y idzie w dół, jak na ekranie. Nowe zaklęcie to nowy wpis tutaj i w `SPELLS`.
 */
const SIGILS: Record<SigilKind, readonly Point[]> = {
  // Kosa: trzonek, ostrze zakręcone w prawo i spirala zwinięta do środka.
  pain: [
    [0, 76], [1.7, 71], [6, 62.5], [10.6, 53.7], [15.6, 44.2], [19, 34.2], [23.3, 23], [27.5, 12.9], [29.2, 8.2], [28.8, 4.2],
    [33.4, 2.3], [40.6, 1], [48.2, 0], [59.2, 0], [69.8, 3.4], [78.6, 7], [85.6, 12.9], [91.3, 20.5], [95.6, 29.4], [100, 40.6],
    [93, 33.2], [85.8, 27.3], [77.2, 21.6], [67.7, 16], [53.7, 12.5], [41.6, 12.5], [37, 15], [33.4, 21], [30.2, 29.4], [28.8, 34],
    [28.5, 46.3], [30.2, 52.6], [33.8, 58.4], [39.1, 63.2], [46.1, 66.4], [52.9, 67.7], [58.1, 67.4], [65.5, 65.8], [71.2, 63.6], [76.1, 60],
    [79.7, 55.2], [81.2, 46.3], [80.3, 39.5], [78.2, 33.2], [74, 27.3], [67.7, 22], [62.4, 19], [50.3, 19], [43.3, 21.6], [38.1, 25.6],
    [34.9, 29.4], [32.8, 33], [32.8, 37.4], [34, 41],
  ],
  // Czaszka: żuchwa, zęby, prawy policzek, sklepienie, oba oczodoły ściągnięte u nasady nosa i lewy policzek.
  death: rounded([
    [75, 76], [62, 76], [53, 72], [44, 76], [32, 76], [27, 74], [27, 69], [35, 70], [39, 58], [43.5, 69], [48, 57], [52.5, 69], [57, 57], [61.5, 69],
    [66, 58], [70, 69], [75, 67], [74.5, 55], [77, 49], [83, 40], [86, 30], [85, 19], [80, 10], [70, 3], [60, 0], [44, 0], [31, 3], [22, 9],
    [15.5, 18], [14, 27], [17, 36], [22, 40], [25, 33], [28, 24], [35, 19.5], [42, 21], [47, 27], [50, 32], [53, 27], [58, 21], [65, 19.5], [72, 23],
    [75, 31], [72, 39], [65, 43.5], [58, 42], [53, 37], [50, 33], [47, 38], [42, 43], [35, 44], [28, 43], [25, 48], [24.5, 55], [26, 62],
  ]),
  // Serce z kroplą w środku.
  healing: rounded([
    [47.5, 14.5], [44, 10], [38, 5], [32, 4], [24, 5], [14, 10], [6.5, 18], [6, 26], [9, 34], [15, 44], [23, 53],
    [32, 60.5], [42, 69.5], [50, 76.5], [55, 74.5], [63, 69.5], [74, 62], [82, 52], [89, 40.5], [93, 29.5], [94, 19.5],
    [91, 11], [86, 5.5], [80, 1.6], [70, 0], [62, 3.8], [57, 7.5], [53, 12.5], [50, 17], [45, 24.5], [41, 34.5],
    [38, 43.5], [38, 48], [42, 55], [46, 57], [55, 57], [62, 53.5], [64, 49.5], [63.8, 44.5], [61, 36], [57, 28.5], [52.5, 22.5],
  ]),
  // Kłódka: korpus, kabłąk i dziurka od klucza w środku.
  lock: rounded([
    [27, 31.3], [22.3, 31.3], [18.8, 73.7], [27, 76], [39.4, 74.4], [65.1, 70.2], [81.2, 70], [78.9, 42.4], [76.5, 33.2], [73.4, 31.1], [59.6, 30.7], [61, 26], [64.1, 15.7], [63.1, 8.4],
    [61, 3.7], [55.5, 0.2], [47.6, 0], [41.5, 1.6], [36.9, 4.9], [32.8, 12.6], [32.4, 15.7], [34.9, 29], [40, 34.2], [41.2, 42.4], [37.3, 54.8], [35.5, 62], [35.5, 67.1], [41.5, 70.6],
    [47.6, 71.3], [55.9, 69.2], [66.2, 61.4], [66.4, 58.5], [62, 51.7], [59.8, 46.5], [59.6, 37.3], [58.1, 33.6], [45.6, 33.8],
  ]),
  // Ślimak: stopa z rogami i muszla zwinięta do środka.
  slow: rounded([
    [15.1, 69.3], [26.9, 73.6], [45.6, 76], [60.3, 76], [76.7, 72.5], [82, 66.2], [84.9, 50.4], [83.6, 40.2], [78.3, 35], [75.1, 37], [72.2, 46.5], [69.6, 58.3], [66.6, 63.2], [60.3, 65.2],
    [52.5, 65.4], [33.8, 63.2], [25.9, 60.2], [18.6, 51.4], [15.8, 37.6], [17, 25.8], [21.9, 14], [32.8, 4.1], [44.6, 0], [55.4, 2], [65.3, 8.1], [71.2, 18.9], [72, 30.7], [70.8, 39.6],
    [65.3, 50.4], [59.4, 54.7], [53.4, 54.9], [37.1, 51], [31.8, 41.5], [29.2, 30.7], [32.8, 23.8], [40.6, 16.5], [48.5, 14.6], [56.4, 16.5], [61.7, 22.8], [63.1, 30.7], [60.3, 39.6], [55, 43.1],
    [49.5, 40.6], [47.7, 35.6], [49.1, 33.5], [51.3, 33.3],
  ]),
  disarm: DISARM,
  silence: DISARM,
  // Opętanie: cztery płaty, które wyrastają z jednego splotu.
  possess: rounded([
    [44.7, 74.8], [39, 75], [19.8, 76], [15.8, 72.2], [15.8, 68.7], [17.6, 65.2], [32.5, 57.4], [25.9, 51.3], [19.8, 40.9], [17.2, 28.7], [17, 16.5], [20.3, 13.7], [24.2, 15.1], [30.3, 22.6],
    [37.2, 32.2], [40.5, 38.4], [37.2, 28.7], [37.2, 16.5], [40.7, 7], [46.8, 0.5], [53.7, 0], [59.8, 3.5], [61.9, 11.3], [59.8, 18.3], [52.3, 31.3], [60.7, 16.5], [65.9, 11], [71.1, 9.2],
    [79, 9.2], [83.3, 13], [84.2, 19.1], [81.6, 27], [78.1, 30.8], [62.4, 40.9], [56.3, 47.8], [53.7, 53], [54.1, 55.8], [62.4, 58.3], [72.9, 63.5], [77, 67.8], [76.3, 70.1], [65, 73.4],
    [50.3, 73.6], [47, 74.3],
  ]),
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
export const SIGIL_LINES = Object.fromEntries(Object.entries(SIGILS).map(([kind, line]) => [kind, resample(line, 1)])) as unknown as Record<SigilKind, readonly Point[]>

/** Co tyle jednostek porównujemy obie linie i o tyle rysunek może się rozminąć ze znakiem. */
const STEP = 2.5
const TOLERANCE = 6
/** Kreska, która pasuje tylko do wcześniejszej części znaku, urwała się przed końcem, choćby K było obok. */
const NEARLY_ALL = 0.75

export interface Verdict {
  /** Jaka część rysunku pokrywa się ze znakiem (0–1). */
  score: number
  /** Ręka oderwała się przed końcem znaku, więc trzeba zacząć od nowa. */
  lifted: boolean
}

/**
 * Jaka część rysunku pokrywa się ze znakiem (0–1). Punkty muszą się zgadzać po kolei,
 * od startu do końca, więc nie pomoże ani rysowanie od tyłu, ani zamazanie całej kartki:
 * każda zbędna kreska obniża wynik tak samo jak brakująca.
 */
export function judge(kind: SigilKind, stroke: readonly Point[]): Verdict {
  const wanted = resample(SIGILS[kind], STEP)
  const drawn = resample(stroke, STEP)
  // Aż tak długa bazgranina i tak nie ma szans, więc nie ma po co jej liczyć.
  if (drawn.length < 2 || drawn.length > wanted.length * 4) return { score: 0, lifted: false }
  // Najdłuższy wspólny podciąg: `best[j]` to wynik dla pierwszych j punktów rysunku.
  let best = new Uint16Array(drawn.length + 1)
  /** Ostatni punkt znaku, do którego rysunek jeszcze coś dołożył. */
  let reached = 0
  wanted.forEach(([x, y], i) => {
    const next = new Uint16Array(drawn.length + 1)
    drawn.forEach(([dx, dy], j) => {
      const near = Math.hypot(dx - x, dy - y) <= TOLERANCE
      next[j + 1] = near ? best[j] + 1 : Math.max(best[j + 1], next[j])
    })
    if (next[drawn.length] > best[drawn.length]) reached = i + 1
    best = next
  })
  const score = best[drawn.length] / Math.max(wanted.length, drawn.length)
  const [end, last] = [wanted[wanted.length - 1], stroke[stroke.length - 1]]
  const away = Math.hypot(last[0] - end[0], last[1] - end[1]) > SPELL_FINISH
  return { score, lifted: away || (score >= SPELL_ACCURACY && reached < wanted.length * NEARLY_ALL) }
}

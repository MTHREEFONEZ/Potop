import { tones } from './palette.ts'
import { Brush, hash2, type Ink, type Surface } from './spray.ts'

// Napisy na murach, mazane palcem: krwią albo ptasimi odchodami. Litery to kreski na siatce 4 × 6.

/** Każda kreska to pary cyfr x, y; (0, 0) to lewy dolny róg litery. */
const LETTERS: Record<string, string> = {
  A: '00 16 26 40|12 32',
  B: '00 06 25 33 03|33 42 30 00',
  C: '45 26 04 02 20 41',
  D: '00 06 25 43 31 00',
  E: '46 06 00 40|03 33',
  F: '46 06 00|03 33',
  G: '45 26 04 02 20 41 43 23',
  H: '00 06|40 46|03 43',
  I: '20 26',
  J: '46 41 20 01',
  K: '00 06|46 03 40',
  L: '06 00 40',
  M: '00 06 23 46 40',
  N: '00 06 40 46',
  O: '20 02 04 26 44 42 20',
  P: '00 06 36 44 33 03',
  R: '00 06 36 44 33 03|23 40',
  S: '45 26 05 04 42 41 20 01',
  T: '06 46|26 20',
  U: '06 02 20 42 46',
  W: '06 10 23 30 46',
  Y: '06 23 46|23 20',
  Z: '06 46 00 40',
  '!': '26 22|21 20',
  // Cztery ślady pazurów.
  '#': '05 10|16 21|27 32|38 43',
  '?': '05 26 45 22|21 20',
}
/** Ogonki, kreski i kropki polskich liter dopisujemy do zwykłych. */
const MARKS: Record<string, readonly [string, string]> = {
  Ą: ['A', '40 5_'],
  Ę: ['E', '40 5_'],
  Ó: ['O', '27 48'],
  Ś: ['S', '27 48'],
  Ć: ['C', '27 48'],
  Ń: ['N', '27 48'],
  Ł: ['L', '-2 24'],
  Ż: ['Z', '27 28'],
  Ź: ['Z', '27 48'],
}
type Point = readonly [number, number]
const digit = (sign: string): number => (sign === '_' || sign === '-' ? -1 : Number(sign))
const strokesOf = (letter: string): Point[][] => {
  const [plain, mark] = MARKS[letter] ?? [letter, '']
  return [...(LETTERS[plain] ?? '').split('|'), mark].filter(Boolean).map((line) => line.split(' ').map((pair): Point => [digit(pair[0]), digit(pair[1])]))
}

const ZEBER = ['ZEBER|WAS WIDZI', 'UCIEKAJ!', 'ON ŻYJE', 'NIE PATRZ|W GÓRĘ', 'ZEBER|NIE ŚPI', 'TU BYŁ|ZEBER', 'ODDAJ|OCZY', 'ON CIĘ|SŁYSZY', 'KRA KRA|KRA', 'ZA TOBĄ', 'GNIAZDO|GŁODNE', 'ZGINIE RÓD|PAPUGÓW', 'PISKLĘTA|CHCĄ JEŚĆ'] as const
const PLAIN = ['UCIEKAJ!', 'NIE MA|WYJŚCIA', 'ZA TOBĄ', 'NIE GAŚ|ŚWIECY', 'CICHO', 'ONE|SŁYSZĄ', 'NIE ŚPIJ'] as const

export interface Writing {
  text: string
  paint: 'blood' | 'dung'
}

/** Co jest napisane na tej ścianie; null, gdy nic. `salt` odróżnia ściany, a `hunted` mówi, czy w lochu mieszka Zeber. */
export function writingOn(salt: number, game: number, odds: number, hunted: boolean): Writing | null {
  if (hash2(salt, game + 501) >= odds) return null
  const all = hunted ? [...ZEBER, ...PLAIN.slice(1, 4)] : PLAIN
  return { text: all[Math.floor(hash2(salt, game + 502) * all.length)], paint: hash2(salt, game + 503) < 0.62 ? 'blood' : 'dung' }
}

const inksOf = (...keys: readonly string[]): readonly Ink[] => {
  const all = tones(8, ...keys)
  return all.map((_, i) => ({ ramp: [all[Math.max(0, i - 1)], all[i], all[Math.min(7, i + 1)]], glows: true, grain: 0.8 }))
}
const INKS = {
  blood: inksOf('#12040a', '#4a0a14', '#9a1620', '#d8342e'),
  dung: inksOf('#0c0a10', '#4a4650', '#a19c98', '#f0ece0'),
  grave: inksOf('#0a080c', '#2a262e', '#4a444a', '#6a6460'),
}
export type Paint = keyof typeof INKS

/** Szerokość litery z odstępem w jednostkach siatki. */
const PITCH = 5.4
const LINE = 9.4

/** Rozmiar napisu w jednostkach siatki. */
export const sizeOf = (text: string): { wide: number; tall: number } => {
  const rows = text.split('|')
  return { wide: Math.max(...rows.map((row) => row.length)) * PITCH, tall: rows.length * LINE }
}

/**
 * Maluje napis. `project` zamienia punkt na murze (w prawo i w górę od środka napisu, w jednostkach siatki)
 * na punkt ekranu i mówi, ile pikseli ma tam jednostka; null – punkt jest za plecami.
 */
export function drawWriting(
  target: Surface,
  text: string,
  paint: Paint,
  light: number,
  project: (u: number, v: number) => { x: number; y: number; scale: number } | null,
  visible: (x: number, y: number) => boolean,
  { seed = 0, shown = 1, neat = false }: { seed?: number; shown?: number; neat?: boolean } = {},
): void {
  const ink = INKS[paint][Math.max(0, Math.min(7, Math.floor(light * 8)))]
  const brush = new Brush(target, { x: 0, y: 0, scale: 1, seed: 31 + (seed % 61), visible })
  const line = (a: Point, b: Point, ra: number, rb: number) => {
    const [from, to] = [project(...a), project(...b)]
    if (!from || !to) return
    brush.line(from.x, -from.y, to.x, -to.y, Math.max(0.5, ra * from.scale), Math.max(0.45, rb * to.scale), ink, neat ? 0.2 : Math.min(1.2, 0.3 * from.scale))
  }
  const rows = text.split('|')
  const all = rows.join('').length
  let index = 0
  rows.forEach((row, r) => {
    const top = ((rows.length - 1) / 2 - r) * LINE - 3
    ;[...row].forEach((letter, column) => {
      const at = index++
      if (at / all >= shown) return
      const luck = (salt: number) => (neat ? 0 : hash2(seed * 31 + at, salt) - 0.5)
      const left = (column - row.length / 2) * PITCH + 0.7 + luck(1) * 0.9
      const base = top + luck(2) * 1.6
      const size = 1 + luck(3) * 0.24
      const lean = luck(4) * 0.3
      // Ślad pazura jest wąski i nie ścieka.
      const thin = letter === '#' ? 0.34 : 1
      const place = ([x, y]: Point): Point => [left + (x + y * lean) * size, base + y * size]
      for (const stroke of strokesOf(letter)) {
        for (let i = 1; i < stroke.length; i++) line(place(stroke[i - 1]), place(stroke[i]), neat ? 0.42 : thin * (0.72 + luck(5 + i) * 0.3), neat ? 0.42 : thin * (0.6 + luck(15 + i) * 0.36))
        // Zacieki: farba spływa z najniższego punktu kreski.
        if (neat || letter === '#' || hash2(seed * 17 + at, 40 + stroke.length) > 0.5) continue
        const low = place(stroke.reduce((a, b) => (b[1] < a[1] ? b : a)))
        const long = (1.5 + hash2(seed + at, 41) * 5) * Math.min(1, (shown - at / all) * 4)
        line(low, [low[0] + luck(42) * 0.3, low[1] - long], 0.42, 0.2)
        line([low[0], low[1] - long], [low[0], low[1] - long - 0.3], 0.42, 0.36)
      }
    })
  })
}

import { pack, type Color } from './palette.ts'
import type { Surface } from './spray.ts'

// Małe rysunki stawiane piksel po pikselu. Każda litera to jeden kolor, a kropka to przezroczystość.

export interface Bitmap {
  readonly width: number
  readonly height: number
  readonly pixels: Uint32Array
}

/** Wspólna paleta ikon. Litery wielkie i małe to jaśniejszy i ciemniejszy odcień tego samego. */
const INKS: Record<string, Color> = Object.fromEntries(
  Object.entries({
    k: '#0b0910',
    n: '#222034',
    // stal
    w: '#f2f6fa',
    S: '#a9b8c4',
    s: '#5f6f80',
    x: '#363f50',
    // złoto i ogień
    Y: '#fbf236',
    y: '#dba425',
    g: '#8a5a1c',
    O: '#df7126',
    // drewno i skóra
    B: '#a2683d',
    b: '#663931',
    d: '#3a2028',
    // czerwień
    P: '#ff9a8a',
    R: '#d9434d',
    r: '#96202f',
    q: '#4f101f',
    // kość
    I: '#efe4c6',
    i: '#b9a888',
    j: '#6d6250',
    // zieleń, fiolet i błękit
    G: '#99e550',
    e: '#5a9a2c',
    f: '#2f4a22',
    V: '#b05a9c',
    v: '#76428a',
    u: '#3b2050',
    C: '#cbdbfc',
    c: '#639bff',
    // teleport
    T: '#5fe0b8',
    t: '#1f9a82',
    h: '#0b4a44',
  }).map(([letter, hex]) => [letter, pack(hex)]),
)

export function bitmap(...rows: string[]): Bitmap {
  const width = Math.max(...rows.map((row) => row.length))
  const pixels = new Uint32Array(width * rows.length)
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) if (row[x] !== '.') pixels[y * width + x] = INKS[row[x]]
  })
  return { width, height: rows.length, pixels }
}

/** Ten sam rysunek w innych kolorach. */
export const recolor = (source: Bitmap, swap: (color: Color) => Color): Bitmap => ({
  ...source,
  pixels: source.pixels.map((color) => (color === 0 ? 0 : swap(color))),
})

/** Rysunek obrócony o ćwierćobroty w prawo. */
export function rotate(source: Bitmap, quarters: number): Bitmap {
  if (quarters === 0) return source
  const { width, height, pixels } = source
  const turned = new Uint32Array(pixels.length)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) turned[x * height + (height - 1 - y)] = pixels[y * width + x]
  }
  return rotate({ width: height, height: width, pixels: turned }, quarters - 1)
}

/** Dwa razy większy rysunek z wygładzonymi schodkami, więc wciąż z pojedynczych pikseli. */
export function enlarge({ width, height, pixels }: Bitmap): Bitmap {
  const at = (x: number, y: number): Color => (x < 0 || y < 0 || x >= width || y >= height ? 0 : pixels[y * width + x])
  const big = new Uint32Array(width * height * 4)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const own = at(x, y)
      const [up, right, down, left] = [at(x, y - 1), at(x + 1, y), at(x, y + 1), at(x - 1, y)]
      const corner = (a: Color, b: Color, c: Color, d: Color) => (a === b && a !== c && b !== d ? a : own)
      const to = y * 2 * width * 2 + x * 2
      big[to] = corner(left, up, down, right)
      big[to + 1] = corner(up, right, left, down)
      big[to + width * 2] = corner(down, left, right, up)
      big[to + width * 2 + 1] = corner(right, down, up, left)
    }
  }
  return { width: width * 2, height: height * 2, pixels: big }
}

/** Wkleja rysunek; (x, y) to jego lewy górny róg. */
export function drawBitmap(buffer: Surface, { width, height, pixels }: Bitmap, x: number, y: number): void {
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const color = pixels[row * width + column]
      if (color !== 0) buffer.set(x + column, y + row, color)
    }
  }
}

/** Wkleja rysunek środkiem w punkcie (x, y). */
export const drawCentered = (buffer: Surface, art: Bitmap, x: number, y: number): void =>
  drawBitmap(buffer, art, Math.round(x - art.width / 2), Math.round(y - art.height / 2))

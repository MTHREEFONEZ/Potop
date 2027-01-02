import { useLayoutEffect, useMemo, useRef } from 'react'
import { tones } from '../render/palette.ts'
import { hash2, PixelBuffer } from '../render/spray.ts'

// Kontury na siatce o wysokości 24. Drugi kontur wycina światło litery.
const letters: Record<string, [number, string]> = {
  A: [27, 'M0 24L3 21 14 -1 25 21 28 24H15L18 21 16 17H9L7 21 10 24Z M10 14H15L12.5 8Z'],
  C: [23, 'M22 -1V9L17 4 13 3 8 6 6 12 8 18 13 21 18 20 23 16 21 22 14 25 6 23 0 16V9L6 2 14 0 19 1Z'],
  D: [27, 'M0 0H15L22 3 27 9V15L22 21 15 24H0L3 21V3Z M9 3V21H14L19 18 21 14V10L19 6 14 3Z'],
  E: [22, 'M0 0H21V8L16 4H9V10H14L17 7V17L14 14H9V20H16L22 15 21 24H0L3 21V3Z'],
  G: [26, 'M22 -1V9L17 4 13 3 8 6 6 12 8 18 13 21 17 20V15L13 12H27L23 15V22L14 25 6 23 0 16V9L6 2 14 0 19 1Z'],
  I: [12, 'M0 0H12L9 3V21L12 24H0L3 21V3Z'],
  J: [19, 'M6 0H19L16 3V18L12 23 7 25 0 23V15L5 21H8L10 18V3Z'],
  K: [26, 'M0 0H12L9 3V11L17 3 14 0H26L14 11 26 24H14L17 21 9 13V21L12 24H0L3 21V3Z'],
  L: [22, 'M0 0H12L9 3V20H16L22 14 21 24H0L3 21V3Z'],
  M: [32, 'M0 0H9L16 13 23 0H32L29 3V21L32 24H20L23 21V9L15 24 7 9V21L10 24H0L3 21V3Z'],
  N: [26, 'M0 0H9L20 14V3L17 0H27L24 3V25L20 24 7 8V21L10 24H0L3 21V3Z'],
  O: [26, 'M0 9L6 2 13 -1 20 2 26 9V15L20 22 13 25 6 22 0 15Z M6 10V14L8 19 13 22 18 19 20 14V10L18 5 13 2 8 5Z'],
  P: [23, 'M0 0H17L23 5V11L17 16H9V21L12 24H0L3 21V3Z M9 3V13H14L17 10V6L14 3Z'],
  R: [25, 'M0 0H17L23 5V10L17 14 23 21 26 24H17L10 14H9V21L12 24H0L3 21V3Z M9 3V11H14L17 9V6L14 3Z'],
  Ś: [22, 'M20 -1V8L16 4 9 3 6 5 7 7 19 12 22 16V20L16 24H5L1 25V16L6 20 14 21 16 19 15 17 3 12 0 8V5L6 0H16Z M9 -2L13 -7H19L13 -2Z'],
  T: [24, 'M0 -1L4 0H20L24 -1V9L19 4H15V21L18 24H6L9 21V4H5L0 9Z'],
  U: [27, 'M0 0H12L9 3V17L11 20 15 21 19 17V3L16 0H27L24 3V18L19 23 13 25 7 23 3 18V3Z'],
  W: [36, 'M0 0H12L10 3 14 15 19 1 24 15 28 3 25 0H36L33 3 24 25 18 13 12 25 3 3Z'],
  Y: [26, 'M0 0H13L10 3 15 10 20 3 17 0H27L24 3 16 14V21L19 24H7L10 21V14Z'],
  Z: [22, 'M1 0H22L8 20H16L22 15 21 24H0L14 4H6L1 9Z'],
}
letters[' '] = [9, '']
letters['1'] = [14, 'M7 0H11V20L14 24H1L5 20V6L0 9V5Z']
letters['2'] = [21, 'M1 8L3 2 10 -1 17 1 20 6 18 12 9 20H16L21 15 20 24H0V21L12 11 14 7 12 3 9 3 6 5 6 9Z']
letters['3'] = [20, 'M1 7L3 1 10 -1 16 1 19 5 17 9 14 11 18 14 20 18 17 23 10 25 3 23 0 18 5 16 7 21 11 21 14 18 12 14 7 13V10L12 9 13 5 10 3 7 4 6 7Z']
letters['4'] = [23, 'M12 0H18V15H23V19H18V21L21 24H9L12 21V19H0V16Z M12 6L5 15H12Z']
letters['5'] = [20, 'M2 0H18L16 5H7V9L12 8 17 10 20 15V19L16 23 10 25 3 23 0 18 5 16 7 21 11 21 14 18V14L11 12 7 12 3 14Z']
letters['6'] = [21, 'M18 1L15 5 11 3 8 5 6 10 11 8 17 10 20 15V18L17 23 11 25 5 23 1 18 0 12 2 5 7 0 12 -1Z M7 13L6 16 8 20 11 21 14 19V15L12 12Z']
letters['7'] = [20, 'M0 7L1 0H20V5L12 14V21L15 24H4L7 21V14L14 5H6Z']
letters['8'] = [21, 'M10 -1L17 1 20 6 17 11 21 17 18 23 10 25 3 23 0 17 4 11 1 6 4 1Z M10 3L7 5V8L10 10 14 8V5Z M10 14L6 17 7 20 10 21 14 20 15 17Z']
letters.Ó = [26, letters.O[1] + ' M10 -3L14 -7H20L14 -3Z']
letters.Ć = [23, letters.C[1] + ' M9 -2L13 -7H19L13 -2Z']

// Dłuższe szeryfy i ostrze środkowego T w godle gry.
const logo: typeof letters = {
  P: [24, 'M-1 -3L5 -1H18L24 4V10L18 16H10V23L13 27 3 32V2Z M10 2V13H15L18 10V5L15 2Z'],
  T: [28, 'M0 -5L7 -3H21L28 -5 27 7 22 1H17V23L19 26 14 34 9 26 11 23V1H6L1 7Z'],
}
const copper = tones(24, '#260a08', '#873217', '#d66939', '#ffae6a', '#fff5bd')
const gold = tones(24, '#310900', '#a34311', '#eb842b', '#ffd27a', '#fffbd5')

export function MetalText({ text }: { text: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const title = text === 'POTOP'
  const glyphs = useMemo(() => Array.from(text.toUpperCase(), (char) => (title && logo[char]) || letters[char]), [title, text])
  const width = glyphs.reduce((x, [advance]) => x + advance + 1, 5)
  const height = title ? 45 : 36

  useLayoutEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    ctx.clearRect(0, 0, width, height)
    ctx.save()
    ctx.translate(3, 8)
    for (const [advance, path] of glyphs) {
      ctx.fill(new Path2D(path), 'evenodd')
      ctx.translate(advance + 1, 0)
    }
    ctx.restore()

    // Odległość od krawędzi w kierunku światła daje jasny skos i ciemną fazę.
    const mask = ctx.getImageData(0, 0, width, height).data
    const inside = (x: number, y: number) => mask[(y * width + x) * 4 + 3] >= 128
    const buffer = new PixelBuffer(width, height)
    const metal = title ? gold : copper
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const grit = hash2(x, y) + hash2(x >> 1, y >> 1) - 1
        if (!inside(x, y)) {
          if (inside(x - 1, y - 2) || inside(x, y - 1)) buffer.set(x, y, metal[1])
          else if (inside(x + 1, y) || inside(x, y + 1)) buffer.set(x, y, metal[4])
          continue
        }
        let light = 15 - (y - 8) * 0.22 + 2 * Math.cos(y * 0.46)
        if (!inside(x, y - 1)) light = 22
        else if (!inside(x, y + 1)) light = 4
        else if (!inside(x - 1, y)) light = 20
        else if (!inside(x + 1, y)) light = 5
        else if (!inside(x - 2, y - 2)) light += 3
        else if (!inside(x + 2, y + 2)) light -= 3
        buffer.set(x, y, metal[Math.max(0, Math.min(23, Math.round(light + grit * 5)))])
      }
    }
    buffer.flush(ctx)
  }, [glyphs, height, title, width])

  return <canvas className="pixels metal" aria-hidden="true" ref={ref} width={width} height={height}>{text}</canvas>
}

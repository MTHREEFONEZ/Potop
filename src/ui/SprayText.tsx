import { useEffect, useRef } from 'react'
import { blend, dim, pack, sheer } from '../render/palette.ts'
import { hash2, PixelBuffer } from '../render/spray.ts'
import { useDensity } from './hooks.ts'

const LINE = 14
const BASELINE = 10
const MARGIN = 3

interface Props {
  text: string
  color: string
  /** Bok jednego „klocka" litery w jednostkach interfejsu. */
  size: number
}

/** Napis zrobiony sprayem: litery z pikselowej czcionki z poszarpanym brzegiem. */
export function SprayText({ text, color, size: units }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const size = Math.max(2, Math.round(units * useDensity()))

  useEffect(() => {
    let timer = 0
    let cancelled = false
    void document.fonts.load('8px Tiny5', text).then(() => {
      const canvas = ref.current
      if (cancelled || !canvas) return

      // Litery w rozmiarze 1:1 służą tylko jako szablon.
      const stencil = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
      stencil.font = '8px Tiny5'
      const columns = Math.ceil(stencil.measureText(text).width) + 1
      stencil.canvas.width = columns
      stencil.canvas.height = LINE
      stencil.font = '8px Tiny5'
      stencil.fillText(text, 0, BASELINE)
      const mask = stencil.getImageData(0, 0, columns, LINE).data
      const block = (column: number, row: number) =>
        column >= 0 && column < columns && row >= 0 && row < LINE && mask[(row * columns + column) * 4 + 3] > 110
      const inked = (x: number, y: number) => {
        const column = Math.floor((x - MARGIN) / size)
        const row = Math.floor((y - MARGIN) / size)
        if (block(column, row)) return true
        // Klocki stykające się tylko rogiem są łączone, żeby kreska się nie rwała.
        const sideX = Math.sign(x - MARGIN - column * size - (size - 1) / 2)
        const sideY = Math.sign(y - MARGIN - row * size - (size - 1) / 2)
        if (sideX === 0 || sideY === 0 || block(column + sideX, row + sideY)) return false
        return block(column + sideX, row) && block(column, row + sideY)
      }

      const width = columns * size + MARGIN * 2
      const height = LINE * size + MARGIN * 2
      canvas.width = width
      canvas.height = height
      canvas.style.width = `calc(var(--px) * ${width})`
      const ctx = canvas.getContext('2d')!

      const near = (x: number, y: number, reach: number) => {
        for (let dy = -reach; dy <= reach; dy++) {
          for (let dx = -reach; dx <= reach; dx++) if (inked(x + dx, y + dy)) return true
        }
        return false
      }
      // Dla każdego piksela: 4 – oświetlony brzeg litery, 3 – litera, 2 – jej cień, 1 – czarna obwódka, 0 – nic.
      const layers = Uint8Array.from({ length: width * height }, (_, i) => {
        const x = i % width
        const y = Math.floor(i / width)
        if (inked(x, y)) return inked(x, y - 1) && inked(x - 1, y) ? 3 : 4
        if (near(x, y, 1)) return 2
        return near(x, y, 2) || inked(x - 2, y - 3) || inked(x - 1, y - 3) ? 1 : 0
      })
      const buffer = new PixelBuffer(width, height)
      const ink = pack(color)
      const tones = Array.from({ length: height }, (_, y) => dim(ink, 1 - 0.17 * Math.max(0, (y - MARGIN) / (BASELINE * size))))
      const bright = blend(ink, sheer(pack('#ffffff'), 0.45))
      const black = pack('#000000')
      const spray = (seed: number) => {
        layers.forEach((layer, i) => {
          const noise = hash2(i, seed)
          // Ubytki farby i pojedyncze krople tuż za brzegiem litery.
          const painted = layer === 4 ? noise > 0.03 : layer === 3 ? noise > 0.05 : layer === 2 && noise < 0.1
          const tone = layer === 4 ? bright : tones[Math.floor(i / width)]
          buffer.pixels[i] = layer === 0 ? 0 : painted ? tone : black
        })
        buffer.flush(ctx)
      }
      let frame = 0
      spray(frame)
      timer = window.setInterval(() => spray(++frame % 3), 260)
    })
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [text, color, size])

  return (
    <canvas
      ref={ref}
      className="pixels"
      width={1}
      height={1}
      style={{ height: `calc(var(--px) * ${LINE * size + MARGIN * 2})` }}
      role="img"
      aria-label={text}
    />
  )
}

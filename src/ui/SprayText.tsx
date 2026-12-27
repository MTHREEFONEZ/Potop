import { useEffect, useRef } from 'react'
import { hash2 } from '../render/spray.ts'

const LINE = 14
const BASELINE = 10
const MARGIN = 3

interface Props {
  text: string
  color: string
  /** Ile pikseli sztuki ma bok jednego „klocka" litery. */
  size: number
}

/** Napis zrobiony sprayem: litery z pikselowej czcionki z poszarpanym brzegiem. */
export function SprayText({ text, color, size }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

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
      // Dla każdego piksela: 3 – litera, 2 – jej brzeg, 1 – czarna obwódka, 0 – nic.
      const layers = Uint8Array.from({ length: width * height }, (_, i) => {
        const x = i % width
        const y = Math.floor(i / width)
        return inked(x, y) ? 3 : near(x, y, 1) ? 2 : near(x, y, 2) ? 1 : 0
      })
      // Im grubsza kreska, tym więcej ubytków zniesie bez szkody dla czytelności.
      const gaps = 0.02 * size
      const spray = (seed: number) => {
        ctx.clearRect(0, 0, width, height)
        layers.forEach((layer, i) => {
          if (layer === 0) return
          const noise = hash2(i, seed)
          const painted = layer === 3 ? noise > gaps : layer === 2 && noise < 0.04
          ctx.fillStyle = painted ? color : '#000'
          ctx.globalAlpha = painted && noise > 0.88 ? 0.65 : 1
          ctx.fillRect(i % width, Math.floor(i / width), 1, 1)
        })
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

import { useEffect, useRef } from 'react'
import { PixelBuffer } from '../render/spray.ts'
import { useDensity } from './hooks.ts'

/** Funkcja rysująca: `unit` to liczba pikseli na jednostkę interfejsu, `time` to sekundy od pojawienia się elementu. */
export type Paint = (buffer: PixelBuffer, unit: number, time: number) => void

interface Props {
  /** Rozmiar w jednostkach interfejsu (--u). */
  width: number
  height: number
  draw: Paint
  /** Ile razy na sekundę rysować od nowa (0 = obraz nieruchomy). */
  fps?: number
  className?: string
  /** Opis dla czytników ekranu; bez niego obrazek jest tylko ozdobą. */
  label?: string
}

/** Małe płótno; jego piksele są tej samej wielkości co piksele sceny. */
export function PixelCanvas({ width, height, draw, fps = 0, className, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const unit = useDensity()
  const columns = Math.round(width * unit)
  const rows = Math.round(height * unit)

  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    const buffer = new PixelBuffer(columns, rows)
    const start = performance.now()
    const paint = () => {
      buffer.clear()
      draw(buffer, unit, (performance.now() - start) / 1000)
      buffer.flush(ctx)
    }
    paint()
    if (fps === 0) return
    const timer = setInterval(paint, 1000 / fps)
    return () => clearInterval(timer)
  }, [columns, rows, unit, draw, fps])

  return (
    <canvas
      ref={ref}
      width={columns}
      height={rows}
      className={className ? `pixels ${className}` : 'pixels'}
      style={{ width: `calc(var(--px) * ${columns})`, height: `calc(var(--px) * ${rows})` }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  )
}

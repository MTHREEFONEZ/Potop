import { useEffect, useRef } from 'react'
import { PixelBuffer } from '../render/spray.ts'

interface Props {
  width: number
  height: number
  /** Funkcja rysująca; dostaje czas w sekundach od pojawienia się elementu. */
  draw: (buffer: PixelBuffer, time: number) => void
  /** Ile razy na sekundę rysować od nowa (0 = obraz nieruchomy). */
  fps?: number
  className?: string
  /** Opis dla czytników ekranu; bez niego obrazek jest tylko ozdobą. */
  label?: string
}

/** Małe płótno, na którym jeden piksel rysunku ma bok równy jednostce --u. */
export function PixelCanvas({ width, height, draw, fps = 0, className, label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    const buffer = new PixelBuffer(width, height)
    const start = performance.now()
    const paint = () => {
      buffer.clear()
      draw(buffer, (performance.now() - start) / 1000)
      buffer.flush(ctx)
    }
    paint()
    if (fps === 0) return
    const timer = setInterval(paint, 1000 / fps)
    return () => clearInterval(timer)
  }, [width, height, draw, fps])

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      className={className ? `pixels ${className}` : 'pixels'}
      style={{ width: `calc(var(--u) * ${width})`, height: `calc(var(--u) * ${height})` }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  )
}

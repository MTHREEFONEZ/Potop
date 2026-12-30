import { useContext, useEffect, useRef } from 'react'
import { PixelBuffer } from '../render/spray.ts'
import { PausedContext } from './paused.ts'

/** Funkcja rysująca; `time` to sekundy od pojawienia się elementu. */
export type Paint = (buffer: PixelBuffer, time: number) => void

interface Props {
  /** Rozmiar w pikselach gry (--px). */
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
  const paused = useContext(PausedContext)
  const pausedRef = useRef(paused)
  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  useEffect(() => {
    const ctx = ref.current!.getContext('2d')!
    const buffer = new PixelBuffer(width, height)
    let last = performance.now()
    let time = 0
    const paint = () => {
      buffer.clear()
      draw(buffer, time / 1000)
      buffer.flush(ctx)
    }
    paint()
    if (fps === 0) return
    const timer = setInterval(() => {
      const now = performance.now()
      if (!pausedRef.current) {
        time += now - last
        paint()
      }
      last = now
    }, 1000 / fps)
    return () => clearInterval(timer)
  }, [width, height, draw, fps])

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      className={className ? `pixels ${className}` : 'pixels'}
      style={{ width: `calc(var(--px) * ${width})`, height: `calc(var(--px) * ${height})` }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  )
}

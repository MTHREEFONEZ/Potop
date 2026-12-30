import { drawIcon, HEARTS } from './icons.ts'
import { PixelCanvas, type Paint } from './PixelCanvas.tsx'

const PAINT: Record<keyof typeof HEARTS, { full: Paint; empty: Paint }> = {
  large: { full: drawIcon(HEARTS.large.full), empty: drawIcon(HEARTS.large.empty) },
  small: { full: drawIcon(HEARTS.small.full), empty: drawIcon(HEARTS.small.empty) },
}

interface Props {
  size: keyof typeof HEARTS
  hp: number
  max: number
  /** Ile serc właśnie przepadło: pękają na oczach gracza. */
  lost: number
}

/** Rząd serc. Utracone serce odpada na wierzchu pustego, więc rząd nie zmienia rozmiaru. */
export function Hearts({ size, hp, max, lost }: Props) {
  const { width, height } = HEARTS[size]
  const { full, empty } = PAINT[size]
  return (
    <div className="row">
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i === 0 && hp === 1 ? 'heart pulse' : 'heart'}>
          <PixelCanvas width={width} height={height} draw={i < hp ? full : empty} />
          {i >= hp && i < hp + lost && <PixelCanvas width={width} height={height} draw={full} className="heart__lost" />}
        </span>
      ))}
    </div>
  )
}

import type { PixelBuffer } from '../render/spray.ts'
import { drawHeart } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'

const full = (b: PixelBuffer) => drawHeart(b, true)
const empty = (b: PixelBuffer) => drawHeart(b, false)

interface Props {
  size: readonly [number, number]
  hp: number
  max: number
  /** Ile serc właśnie przepadło: pękają na oczach gracza. */
  lost: number
}

/** Rząd serc. Utracone serce odpada na wierzchu pustego, więc rząd nie zmienia rozmiaru. */
export function Hearts({ size: [width, height], hp, max, lost }: Props) {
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

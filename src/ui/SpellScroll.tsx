import { useCallback, useContext, useRef, type CSSProperties, type PointerEvent } from 'react'
import type { Point } from '../game/spells.ts'
import type { SigilKind } from '../game/types.ts'
import { drawSpellScroll, SCROLL, toSigil } from '../render/spells.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { PausedContext } from './paused.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { play } from './useSounds.ts'

interface Props {
  spell: SigilKind
  /** Gracz puścił przycisk myszy: cała kreska w jednostkach znaku. */
  onDraw: (stroke: readonly Point[]) => void
}

/** Krótsza kreska (w jednostkach znaku) to przypadkowe kliknięcie, a nie próba. */
const TAP = 5

/** Pergamin, na którym gracz jedną kreską rysuje znak zaklęcia. Puszczenie przycisku kończy próbę: następna zaczyna się od nowa. */
export function SpellScroll({ spell, onDraw }: Props) {
  const stroke = useRef<Point[]>([])
  /** Kiedy pióro ostatnio zaskrzypiało. */
  const scratched = useRef(0)
  const paused = useContext(PausedContext)
  const paint = useCallback((buffer: PixelBuffer, time: number) => drawSpellScroll(buffer, spell, stroke.current, time), [spell])

  const pointOf = (event: PointerEvent<HTMLDivElement>, { clientX, clientY }: { clientX: number; clientY: number } = event): Point => {
    const box = event.currentTarget.getBoundingClientRect()
    return toSigil(((clientX - box.left) / box.width) * SCROLL.width, ((clientY - box.top) / box.height) * SCROLL.height)
  }

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (paused || event.button !== 0) return
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    stroke.current = [pointOf(event)]
  }

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (paused || stroke.current.length === 0) return
    // Przy szybkim ruchu przeglądarka zbiera kilka punktów w jedno zdarzenie.
    const passed = event.nativeEvent.getCoalescedEvents?.() ?? []
    for (const at of passed.length > 0 ? passed : [event]) stroke.current.push(pointOf(event, at))
    if (event.timeStamp - scratched.current > 55) {
      scratched.current = event.timeStamp
      play('scribble')
    }
  }

  const onPointerUp = () => {
    const drawn = stroke.current
    stroke.current = []
    if (drawn.some(([x, y]) => Math.hypot(x - drawn[0][0], y - drawn[0][1]) > TAP)) onDraw(drawn)
  }

  return (
    <div
      className="spell-scroll"
      style={{ '--bottom': SCROLL.bottom } as CSSProperties}
      data-testid="pergamin"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (stroke.current = [])}
    >
      <PixelCanvas width={SCROLL.width} height={SCROLL.height} draw={paint} fps={30} label="Znak zaklęcia do narysowania, od S do K" />
    </div>
  )
}

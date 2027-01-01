import { useCallback, useContext, useRef } from 'react'
import { DODGE_KEYS } from '../game/config.ts'
import type { Phase } from '../game/types.ts'
import { C } from '../render/palette.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { isKey, useKeyboard } from './hooks.ts'
import { drawKeycap } from './icons.ts'
import { PausedContext } from './paused.ts'
import { PixelCanvas } from './PixelCanvas.tsx'

const KEY = 26

interface Props {
  phase: Extract<Phase, { name: 'finish' | 'blow' }>
  phaseId: number
  onPress: (key: string, overlap: number) => void
}

/**
 * Wykończeniówka: klawisz leci z lewej na prawą, a trafić trzeba w pole na środku. Liczy się to, co widać:
 * jaka część klawisza jest w polu w chwili naciśnięcia. Pas i licznik ciosów nie ruszają się z miejsca.
 */
export function FinishLane({ phase, phaseId, onPress }: Props) {
  const paused = useContext(PausedContext)
  const zone = useRef<HTMLDivElement>(null)
  const flying = useRef<HTMLDivElement>(null)
  const { keys, step } = phase
  const letter = keys[step]
  const struck = phase.name === 'blow'
  const paint = useCallback((buffer: PixelBuffer) => drawKeycap(buffer, letter, struck ? C.greenLight : C.yellow, struck), [letter, struck])

  useKeyboard((event) => {
    if (paused || struck || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
    // Reszta klawiatury się nie liczy, tak samo jak przy unikach.
    const key = DODGE_KEYS.find((name) => isKey(event, name))
    if (!key || !zone.current || !flying.current) return
    const [field, cap] = [zone.current, flying.current].map((element) => element.getBoundingClientRect())
    // Zanim klawisz wyleci na ekran, naciśnięcie jeszcze nic nie psuje.
    if (cap.right <= 0) return
    onPress(key, Math.max(0, Math.min(field.right, cap.right) - Math.max(field.left, cap.left)) / cap.width)
  })

  return (
    <div className="lane" data-testid="wykonczenie" data-key={letter} data-step={step} data-armed={!struck}>
      <div className="lane__steps" role="img" aria-label={`Cios ${step + 1} z ${keys.length}`}>
        {keys.map((_, index) => (
          <i key={index} data-done={index < step || (struck && index === step)} />
        ))}
      </div>
      <div className="lane__track">
        <div ref={zone} className="lane__zone" />
        {!struck && (
          <div key={phaseId} ref={flying} className="lane__key" style={{ animationDuration: `${phase.ms}ms`, animationDelay: `${phase.lead}ms` }}>
            <PixelCanvas width={KEY} height={KEY} draw={paint} label={letter} />
          </div>
        )}
      </div>
    </div>
  )
}

import { useCallback } from 'react'
import type { TileSpec } from '../game/types.ts'
import { C } from '../render/palette.ts'
import { drawTileCard } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawFrame } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { KIND_NAMES, SHAPE_NAMES } from './text.ts'

const CARD = { width: 74, height: 88 }
const PLAN = 54

const windowFrame = (b: PixelBuffer) => drawFrame(b, C.green, 60)
const idleFrame = (b: PixelBuffer) => drawFrame(b, C.greenDark, 70)
const focusFrame = (b: PixelBuffer) => drawFrame(b, C.yellow, 70)

interface Props {
  options: readonly [TileSpec, TileSpec]
  focused: 0 | 1
  onFocus: (index: 0 | 1) => void
  onPick: (index: 0 | 1) => void
  onCancel: () => void
}

/** Okno wyboru jednej z dwóch płytek. Ma stały rozmiar niezależnie od nazw. */
export function TileChoice({ options, focused, onFocus, onPick, onCancel }: Props) {
  return (
    <div className="shade">
      <div role="dialog" aria-modal="true" aria-labelledby="wybor-tytul" className="window window--choice" data-testid="okno">
        <PixelCanvas width={176} height={136} draw={windowFrame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="wybor-tytul" className="label">
            Co kryje ciemność?
          </h2>
        </header>
        <div className="window__body cards">
          {([0, 1] as const).map((index) => (
            <TileCard
              key={index}
              index={index}
              spec={options[index]}
              focused={focused === index}
              onFocus={onFocus}
              onPick={onPick}
            />
          ))}
        </div>
        <footer className="window__footer" data-testid="okno-stopka">
          <span className="hint">
            <kbd>1</kbd> <kbd>2</kbd> połóż płytkę
          </span>
          <button
            type="button"
            tabIndex={-1}
            className="hint hint--button"
            onMouseDown={(event) => event.preventDefault()}
            onClick={onCancel}
          >
            <kbd>Esc</kbd> wróć
          </button>
        </footer>
      </div>
    </div>
  )
}

interface CardProps {
  index: 0 | 1
  spec: TileSpec
  focused: boolean
  onFocus: (index: 0 | 1) => void
  onPick: (index: 0 | 1) => void
}

function TileCard({ index, spec, focused, onFocus, onPick }: CardProps) {
  const paint = useCallback((buffer: PixelBuffer) => drawTileCard(buffer, spec), [spec])
  return (
    <button
      type="button"
      tabIndex={-1}
      className="card"
      data-focused={focused}
      data-testid={`przelacz-${index + 1}`}
      data-kind={spec.kind}
      data-shape={spec.shape}
      onMouseEnter={() => onFocus(index)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => onPick(index)}
    >
      <PixelCanvas width={CARD.width} height={CARD.height} draw={focused ? focusFrame : idleFrame} className="card__frame" />
      <PixelCanvas width={PLAN} height={PLAN} draw={paint} />
      <span className="card__kind" data-kind={spec.kind}>
        {KIND_NAMES[spec.kind]}
      </span>
      <span className="card__shape">{SHAPE_NAMES[spec.shape]}</span>
      <kbd className="card__key">{index + 1}</kbd>
    </button>
  )
}

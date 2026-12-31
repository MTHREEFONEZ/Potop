import type { ItemKind, SpellKind } from '../game/types.ts'
import { C } from '../render/palette.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawFrame, drawItemIcon } from './icons.ts'
import { PixelCanvas, type Paint } from './PixelCanvas.tsx'
import { ITEM_NAMES, spellEffect } from './text.ts'

const WINDOW = { width: 222, height: 76 }
const CARD = { width: 66, height: 55 }
const ICON = 20

const windowFrame = (b: PixelBuffer) => drawFrame(b, C.orange, 62)
const idleFrame = (b: PixelBuffer) => drawFrame(b, C.brown, 70)
const focusFrame = (b: PixelBuffer) => drawFrame(b, C.yellow, 70)
const SPELL_PAINT: Record<SpellKind, Paint> = {
  pain: drawItemIcon('pain'),
  death: drawItemIcon('death'),
  healing: drawItemIcon('healing'),
}

interface Props {
  items: readonly ItemKind[]
  /** Miejsca w plecaku, po jednym na każdy rodzaj zaklęcia. */
  slots: readonly number[]
  aimed: number
  onAim: (index: number) => void
  onPick: (slot: number) => void
}

/** Potwór jest ogłuszony, a gracz ma różne zwoje: wybiera, który rzuci. Okno wisi nad panelem walki, więc widać uciekający czas, a życie gracza zostaje odsłonięte. */
export function SpellChoice({ items, slots, aimed, onAim, onPick }: Props) {
  return (
    <div role="dialog" aria-labelledby="zaklecia-tytul" className="window window--spells" data-testid="wybor-zaklecia">
      <PixelCanvas width={WINDOW.width} height={WINDOW.height} draw={windowFrame} className="window__frame" />
      <header className="window__header">
        <h2 id="zaklecia-tytul" className="label">
          Które zaklęcie rzucasz?
        </h2>
        <span className="hint">
          <kbd>A</kbd> <kbd>D</kbd> wybierz
        </span>
      </header>
      <div className="window__body cards">
        {slots.map((slot, index) => {
          const spell = items[slot] as SpellKind
          return (
            <button
              key={slot}
              type="button"
              tabIndex={-1}
              className="card card--spell"
              data-focused={slot === aimed}
              data-testid={`zaklecie-${slot + 1}`}
              data-item={spell}
              onMouseEnter={() => onAim(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onPick(slot)}
            >
              <PixelCanvas width={CARD.width} height={CARD.height} draw={slot === aimed ? focusFrame : idleFrame} className="card__frame" />
              <span className="card__note">
                <kbd>{slot + 1}</kbd>
              </span>
              <PixelCanvas width={ICON} height={ICON} draw={SPELL_PAINT[spell]} />
              <span className="card__kind">{ITEM_NAMES[spell].name}</span>
              <span className="card__note">{spellEffect(spell)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

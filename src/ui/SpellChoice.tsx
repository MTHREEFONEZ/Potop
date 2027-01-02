import type { CSSProperties } from 'react'
import { keyOfSlot, POOL_SLOT, spellAt } from '../game/reducer.ts'
import type { GameState, SpellKind } from '../game/types.ts'
import { C } from '../render/palette.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawFrame, drawItemIcon } from './icons.ts'
import { PixelCanvas, type Paint } from './PixelCanvas.tsx'
import { ITEM_NAMES, spellEffect } from './text.ts'

const HEIGHT = { window: 76, card: 55 }
/** Krasnal może mieć do wyboru aż sześć zaklęć: wtedy karty są węższe, żeby zmieściły się w jednym rzędzie. */
const sizesOf = (count: number) => {
  const card = count > 4 ? 52 : 66
  return { card, window: Math.max(222, count * (card + 4) + 14) }
}
const ICON = 20
/** Na wąskich kartach pełna nazwa nie mieści się w ramce. */
const SHORT: Record<SpellKind, string> = { pain: 'Ból', death: 'Śmierć', healing: 'Leczenie' }

const windowFrame = (b: PixelBuffer) => drawFrame(b, C.orange, 62)
const idleFrame = (b: PixelBuffer) => drawFrame(b, C.brown, 70)
const focusFrame = (b: PixelBuffer) => drawFrame(b, C.yellow, 70)
const SPELL_PAINT: Record<SpellKind, Paint> = {
  pain: drawItemIcon('pain'),
  death: drawItemIcon('death'),
  healing: drawItemIcon('healing'),
}

interface Props {
  state: GameState
  /** Miejsca w plecaku, po jednym na każdy rodzaj zaklęcia, a u krasnala także pula. */
  slots: readonly number[]
  aimed: number
  onAim: (index: number) => void
  onPick: (slot: number) => void
}

/** Potwór jest ogłuszony, a gracz ma różne zwoje: wybiera, który rzuci. Okno wisi nad panelem walki, więc widać uciekający czas, a życie gracza zostaje odsłonięte. */
export function SpellChoice({ state, slots, aimed, onAim, onPick }: Props) {
  const sizes = sizesOf(slots.length)
  return (
    <div role="dialog" aria-labelledby="zaklecia-tytul" className="window window--spells" style={{ '--w': sizes.window, '--card': sizes.card } as CSSProperties} data-testid="wybor-zaklecia">
      <PixelCanvas width={sizes.window} height={HEIGHT.window} draw={windowFrame} className="window__frame" />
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
          const spell = spellAt(state, slot)!
          const echoed = slot >= POOL_SLOT
          return (
            <button
              key={slot}
              type="button"
              tabIndex={-1}
              className="card card--spell"
              data-focused={slot === aimed}
              data-echo={echoed}
              data-testid={`zaklecie-${keyOfSlot(slot)}`}
              data-item={spell}
              onMouseEnter={() => onAim(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onPick(slot)}
            >
              <PixelCanvas width={sizes.card} height={HEIGHT.card} draw={slot === aimed ? focusFrame : idleFrame} className="card__frame" />
              <span className="card__note">
                <kbd>{keyOfSlot(slot)}</kbd>{echoed && ` echo ×${state.used[spell]}`}
              </span>
              <PixelCanvas width={ICON} height={ICON} draw={SPELL_PAINT[spell]} />
              <span className="card__kind">{slots.length > 4 ? SHORT[spell] : ITEM_NAMES[spell].name}</span>
              <span className="card__note">{spell === 'healing' ? 'odlot' : spellEffect(spell)}{echoed && ', −1 ruch'}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

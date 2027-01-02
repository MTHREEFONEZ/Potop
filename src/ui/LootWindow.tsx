import type { ReactNode } from 'react'
import { HERO_RULES } from '../game/config.ts'
import { belongingsOf, currentPlayer, hasRoomFor } from '../game/reducer.ts'
import type { GameState, ItemKind, Phase } from '../game/types.ts'
import { C, PLAYER_LOOKS } from '../render/palette.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawFrame, drawItemIcon } from './icons.ts'
import { PixelCanvas, type Paint } from './PixelCanvas.tsx'
import { ITEM_NAMES } from './text.ts'

const CARD = { width: 52, height: 58 }
const ICON = 20
/** Tyle rzeczy może mieć gracz najwięcej, razem z kluczem: okno od razu ma miejsce na wszystkie. */
const PLACES = 1 + Math.max(...Object.values(HERO_RULES).map(({ weapons, spells }) => weapons + spells))

const lootFrame = (b: PixelBuffer) => drawFrame(b, C.red, 61)
const dropFrame = (b: PixelBuffer) => drawFrame(b, C.brownLight, 62)
const idleFrame = (b: PixelBuffer) => drawFrame(b, C.brown, 73)
const focusFrame = (b: PixelBuffer) => drawFrame(b, C.yellow, 73)
const PAINT: Record<ItemKind, Paint> = {
  key: drawItemIcon('key'),
  pain: drawItemIcon('pain'),
  death: drawItemIcon('death'),
  healing: drawItemIcon('healing'),
  daggers: drawItemIcon('daggers'),
  sword: drawItemIcon('sword'),
  axe: drawItemIcon('axe'),
  wrecker: drawItemIcon('wrecker'),
}
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface Choosing {
  state: GameState
  focused: number
  onFocus: (index: number) => void
}

/** Bestia zabiera ofierze jedną rzecz. */
export function LootWindow({ state, phase, focused, onFocus, onTake }: Choosing & { phase: Extract<Phase, { name: 'loot' }>; onTake: (index: number) => void }) {
  const goods = belongingsOf(state.players[phase.victim])
  const fits = hasRoomFor(currentPlayer(state), goods[focused] ?? goods[0])
  return (
    <GoodsWindow goods={goods} focused={focused} frame={lootFrame} verb="zabierz" note={fits ? '' : 'Nie masz miejsca: zostanie na ziemi.'} onFocus={onFocus} onTake={onTake}>
      Co zabierasz? <span style={{ color: PLAYER_LOOKS[phase.victim].hex }}>{PLAYER_LOOKS[phase.victim].name}</span>
    </GoodsWindow>
  )
}

/** Gracz wyrzuca własną rzecz na ziemię. */
export function DropWindow({ state, focused, onFocus, onDrop, onCancel }: Choosing & { onDrop: (index: number) => void; onCancel: () => void }) {
  return (
    <GoodsWindow goods={belongingsOf(currentPlayer(state))} focused={focused} frame={dropFrame} verb="wyrzuć" note="Nie tracisz ruchu. Rzecz podniesie każdy, kto tu wejdzie." onFocus={onFocus} onTake={onDrop} onCancel={onCancel}>
      Co wyrzucasz na ziemię?
    </GoodsWindow>
  )
}

interface Props {
  goods: readonly ItemKind[]
  focused: number
  frame: Paint
  /** Co stanie się z wybraną rzeczą. */
  verb: string
  note: string
  children: ReactNode
  onFocus: (index: number) => void
  onTake: (index: number) => void
  onCancel?: () => void
}

/** Wybór jednej rzeczy. Okno ma stały rozmiar, bez względu na to, ile ich jest. */
function GoodsWindow({ goods, focused, frame, verb, note, children, onFocus, onTake, onCancel }: Props) {
  return (
    <div className="shade">
      <div role="dialog" aria-modal="true" aria-labelledby="rabunek-tytul" className="window window--loot" data-testid="okno" data-goods={goods.length}>
        <PixelCanvas width={346} height={116} draw={frame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="rabunek-tytul" className="label label--foe">
            {children}
          </h2>
        </header>
        <div className="window__body cards">
          {Array.from({ length: PLACES }, (_, index) => {
            const item = goods[index]
            return (
              <button
                key={index}
                type="button"
                tabIndex={-1}
                className="card card--loot"
                disabled={!item}
                data-focused={index === focused && Boolean(item)}
                data-testid={`przelacz-${index + 1}`}
                data-item={item}
                onMouseEnter={() => item && onFocus(index)}
                onMouseDown={keepFocus}
                onClick={() => onTake(index)}
              >
                {item && (
                  <>
                    <PixelCanvas width={CARD.width} height={CARD.height} draw={index === focused ? focusFrame : idleFrame} className="card__frame" />
                    <span className="card__note">
                      <kbd>{index + 1}</kbd>
                    </span>
                    <PixelCanvas width={ICON} height={ICON} draw={PAINT[item]} />
                    <span className="card__kind">{ITEM_NAMES[item].name}</span>
                  </>
                )}
              </button>
            )
          })}
        </div>
        <footer className="window__footer" data-testid="okno-stopka">
          <span className="hint">
            <kbd>A</kbd> <kbd>D</kbd> wybierz
          </span>
          <button type="button" tabIndex={-1} className="hint hint--strong hint--button" data-testid="zabierz" onMouseDown={keepFocus} onClick={() => onTake(focused)}>
            <kbd>Enter</kbd> {verb}
          </button>
          {onCancel && (
            <button type="button" tabIndex={-1} className="hint hint--button" data-testid="zostaw" onMouseDown={keepFocus} onClick={onCancel}>
              <kbd>Esc</kbd> zostaw
            </button>
          )}
          <span className="loot__note">{note}</span>
        </footer>
      </div>
    </div>
  )
}

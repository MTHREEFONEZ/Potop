import { INVENTORY_SLOTS, WEAPON_SLOTS } from '../game/config.ts'
import { belongingsOf, currentPlayer, isWeapon } from '../game/reducer.ts'
import type { GameState, ItemKind, Phase } from '../game/types.ts'
import { C, PLAYER_LOOKS } from '../render/palette.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawFrame, drawItemIcon } from './icons.ts'
import { PixelCanvas, type Paint } from './PixelCanvas.tsx'
import { ITEM_NAMES } from './text.ts'

const CARD = { width: 52, height: 58 }
const ICON = 20
/** Tyle rzeczy może mieć gracz najwięcej: okno od razu ma miejsce na wszystkie. */
const PLACES = WEAPON_SLOTS + INVENTORY_SLOTS

const windowFrame = (b: PixelBuffer) => drawFrame(b, C.red, 61)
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
}
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface Props {
  state: GameState
  phase: Extract<Phase, { name: 'loot' }>
  focused: number
  onFocus: (index: number) => void
  onTake: (index: number) => void
}

/** Bestia zabiera ofierze jedną rzecz. Okno ma stały rozmiar, bez względu na to, ile ich jest. */
export function LootWindow({ state, phase, focused, onFocus, onTake }: Props) {
  const goods = belongingsOf(state.players[phase.victim])
  const { weapons, items } = currentPlayer(state)
  const aimed = goods[focused] ?? goods[0]
  const fits = isWeapon(aimed) ? weapons.length < WEAPON_SLOTS : items.length < INVENTORY_SLOTS
  return (
    <div className="shade">
      <div role="dialog" aria-modal="true" aria-labelledby="rabunek-tytul" className="window window--loot" data-testid="okno" data-goods={goods.length}>
        <PixelCanvas width={346} height={116} draw={windowFrame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="rabunek-tytul" className="label label--foe">
            Co zabierasz? <span style={{ color: PLAYER_LOOKS[phase.victim].hex }}>{PLAYER_LOOKS[phase.victim].name}</span>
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
            <kbd>Enter</kbd> zabierz
          </button>
          <span className="loot__note">{fits ? '' : 'Nie masz miejsca: zostanie na ziemi.'}</span>
        </footer>
      </div>
    </div>
  )
}

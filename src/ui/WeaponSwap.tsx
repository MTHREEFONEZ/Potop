import { bonusOf } from '../game/reducer.ts'
import type { Player, WeaponKind } from '../game/types.ts'
import { C } from '../render/palette.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawFrame, drawItemIcon } from './icons.ts'
import { PixelCanvas, type Paint } from './PixelCanvas.tsx'
import { ITEM_NAMES } from './text.ts'

const CARD = { width: 58, height: 62 }
const ICON = 20

const windowFrame = (b: PixelBuffer) => drawFrame(b, C.orange, 60)
const newFrame = (b: PixelBuffer) => drawFrame(b, C.green, 71)
const idleFrame = (b: PixelBuffer) => drawFrame(b, C.brown, 70)
const focusFrame = (b: PixelBuffer) => drawFrame(b, C.yellow, 70)
const WEAPON_PAINT: Record<WeaponKind, Paint> = {
  daggers: drawItemIcon('daggers'),
  sword: drawItemIcon('sword'),
  axe: drawItemIcon('axe'),
  wrecker: drawItemIcon('wrecker'),
}

interface Props {
  found: WeaponKind
  player: Player
  focused: number
  onFocus: (slot: number) => void
  onSwap: (slot: number) => void
  onCancel: () => void
}

/** Oba miejsca na broń są zajęte: gracz wskazuje, co wyrzuca na ziemię. Okno ma stały rozmiar. */
export function WeaponSwap({ found, player, focused, onFocus, onSwap, onCancel }: Props) {
  return (
    <div className="shade">
      <div role="dialog" aria-modal="true" aria-labelledby="zamiana-tytul" className="window window--swap" data-testid="okno">
        <PixelCanvas width={222} height={112} draw={windowFrame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="zamiana-tytul" className="label label--weapons">
            Którą broń wyrzucasz?
          </h2>
        </header>
        <div className="window__body cards">
          <div className="card" data-testid="nowa-bron" data-item={found}>
            <PixelCanvas width={CARD.width} height={CARD.height} draw={newFrame} className="card__frame" />
            <span className="card__note">na ziemi</span>
            <WeaponFace player={player} weapon={found} />
          </div>
          <span className="cards__arrow" aria-hidden="true">
            &gt;
          </span>
          {player.weapons.map((weapon, slot) => (
            <button
              key={slot}
              type="button"
              tabIndex={-1}
              className="card"
              data-focused={focused === slot}
              data-testid={`przelacz-${slot + 1}`}
              data-item={weapon}
              onMouseEnter={() => onFocus(slot)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSwap(slot)}
            >
              <PixelCanvas width={CARD.width} height={CARD.height} draw={focused === slot ? focusFrame : idleFrame} className="card__frame" />
              <span className="card__note">
                <kbd>{slot + 1}</kbd>
              </span>
              <WeaponFace player={player} weapon={weapon} />
            </button>
          ))}
        </div>
        <footer className="window__footer" data-testid="okno-stopka">
          <span className="hint">
            <kbd>1</kbd> <kbd>2</kbd> wyrzuć i weź nową
          </span>
          <button type="button" tabIndex={-1} className="hint hint--button" data-testid="zostaw" onMouseDown={(event) => event.preventDefault()} onClick={onCancel}>
            <kbd>Esc</kbd> zostaw
          </button>
        </footer>
      </div>
    </div>
  )
}

function WeaponFace({ player, weapon }: { player: Player; weapon: WeaponKind }) {
  return (
    <>
      <PixelCanvas width={ICON} height={ICON} draw={WEAPON_PAINT[weapon]} />
      <span className="card__kind">{ITEM_NAMES[weapon].name}</span>
      <span className="card__bonus">+{bonusOf(player, weapon)}</span>
    </>
  )
}

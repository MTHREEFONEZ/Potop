import type { CSSProperties } from 'react'
import { bonusOf, isSpell } from '../game/reducer.ts'
import type { Player, SpellKind, WeaponKind } from '../game/types.ts'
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
type Goods = WeaponKind | SpellKind
const ITEM_PAINT: Record<Goods, Paint> = {
  pain: drawItemIcon('pain'),
  death: drawItemIcon('death'),
  healing: drawItemIcon('healing'),
  daggers: drawItemIcon('daggers'),
  sword: drawItemIcon('sword'),
  axe: drawItemIcon('axe'),
  wrecker: drawItemIcon('wrecker'),
}

interface Props {
  found: Goods
  player: Player
  focused: number
  onFocus: (slot: number) => void
  onSwap: (slot: number) => void
  onCancel: () => void
}

/** Na broń albo zwój z ziemi nie ma miejsca: gracz wskazuje, co za nie wyrzuca. Okno ma od razu miejsce na wszystkie karty. */
export function WeaponSwap({ found, player, focused, onFocus, onSwap, onCancel }: Props) {
  const scrolls = isSpell(found)
  const goods: readonly Goods[] = scrolls ? player.items : player.weapons
  const width = Math.max(222, 94 + goods.length * 62 + (scrolls ? 8 : 0))
  return (
    <div className="shade">
      <div role="dialog" aria-modal="true" aria-labelledby="zamiana-tytul" className="window window--swap" style={{ '--w': width } as CSSProperties} data-testid="okno">
        <PixelCanvas width={width} height={112} draw={windowFrame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="zamiana-tytul" className="label label--weapons">
            {scrolls ? 'Który zwój wyrzucasz?' : 'Którą broń wyrzucasz?'}
          </h2>
        </header>
        <div className="window__body cards">
          <div className={scrolls ? 'card card--loot' : 'card'} data-testid="nowa-bron" data-item={found}>
            <PixelCanvas width={CARD.width} height={CARD.height} draw={newFrame} className="card__frame" />
            <span className="card__note">na ziemi</span>
            <Face player={player} item={found} />
          </div>
          <span className="cards__arrow" aria-hidden="true">
            &gt;
          </span>
          {goods.map((item, slot) => (
            <button
              key={slot}
              type="button"
              tabIndex={-1}
              className={scrolls ? 'card card--loot' : 'card'}
              data-focused={focused === slot}
              data-testid={`przelacz-${slot + 1}`}
              data-item={item}
              onMouseEnter={() => onFocus(slot)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onSwap(slot)}
            >
              <PixelCanvas width={CARD.width} height={CARD.height} draw={focused === slot ? focusFrame : idleFrame} className="card__frame" />
              <span className="card__note">
                <kbd>{slot + 1}</kbd>
              </span>
              <Face player={player} item={item} />
            </button>
          ))}
        </div>
        <footer className="window__footer" data-testid="okno-stopka">
          <span className="hint">
            <kbd>1</kbd>-<kbd>{goods.length}</kbd> wyrzuć i weź z ziemi
          </span>
          <button type="button" tabIndex={-1} className="hint hint--button" data-testid="zostaw" onMouseDown={(event) => event.preventDefault()} onClick={onCancel}>
            <kbd>Esc</kbd> zostaw
          </button>
        </footer>
      </div>
    </div>
  )
}

function Face({ player, item }: { player: Player; item: Goods }) {
  return (
    <>
      <PixelCanvas width={ICON} height={ICON} draw={ITEM_PAINT[item]} />
      <span className="card__kind">{ITEM_NAMES[item].name}</span>
      {!isSpell(item) && <span className="card__bonus">+{bonusOf(player, item)}</span>}
    </>
  )
}

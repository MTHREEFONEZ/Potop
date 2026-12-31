import { useCallback } from 'react'
import { DIRS, cellKey, joinAt, turnDir, type Join } from '../game/dungeon.ts'
import { plannedTile } from '../game/reducer.ts'
import type { GameState, Phase } from '../game/types.ts'
import { bitmap, drawCentered } from '../render/bitmap.ts'
import { C } from '../render/palette.ts'
import { drawPlacement, JOIN_MARKS, NEARBY_SIZE } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawFrame } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { FORM_NAMES, KIND_NAMES, WONDER_NAMES } from './text.ts'

const WINDOW = { width: 230, height: 160 }
const JOIN_MARK = 11
const TURN_MARK = { width: 13, height: 11 }

const windowFrame = (b: PixelBuffer) => drawFrame(b, C.green, 60)

const TURN_RIGHT = ['...GGGG..G.', '..G....G.GG', '.G......GGG', 'G......GGGG', 'G..........', 'G.........G', '.G.......G.', '..G.....G..', '...GGGGG...']
const mirrored = (rows: readonly string[]) => rows.map((row) => [...row].reverse().join(''))
const turnMark = (rows: readonly string[]) => {
  const art = bitmap(...rows)
  return (b: PixelBuffer) => drawCentered(b, art, b.width / 2, b.height / 2)
}
const TURN_PAINT = { left: turnMark(mirrored(TURN_RIGHT)), right: turnMark(TURN_RIGHT) }

const JOIN_ROWS = (
  [
    ['road', 'nowe drogi'],
    ['link', 'połączenia'],
    ['blocked', 'zawały'],
  ] as const
).map(([join, name]) => ({
  join,
  name,
  draw: (b: PixelBuffer) => drawCentered(b, JOIN_MARKS[join], b.width / 2, b.height / 2),
}))

/** Kliknięcie w interfejs nie może odebrać grze klawiatury. */
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface Props {
  state: GameState
  phase: Extract<Phase, { name: 'choose' }>
  onSwitch: (card: number) => void
  onRotate: (step: 1 | -1) => void
  onPlace: () => void
}

/**
 * Wylosowana płytka: gracz może ją tylko obrócić, a Szamanka wybiera jedną z dwóch. Podgląd
 * pokazuje osiem pól wokół niej. Okna nie da się zamknąć bez położenia płytki, a jego rozmiar jest stały.
 */
export function TileChoice({ state, phase, onSwitch, onRotate, onPlace }: Props) {
  const { cards, card, turn, target, dir } = phase
  const { spec, options } = cards[card]
  const paint = useCallback((buffer: PixelBuffer) => drawPlacement(buffer, state, phase), [state, phase])
  const tiles = { ...state.tiles, [cellKey(target)]: plannedTile(phase, state.world) }
  // Strona, z której wchodzi gracz, zawsze pasuje, więc jej nie liczymy.
  const joins = DIRS.filter((side) => side !== turnDir(dir, 2)).map((side) => joinAt(tiles, target, side))
  const count = (join: Join) => joins.filter((other) => other === join).length
  const only = options.length === 1

  return (
    <div className="shade">
      <div role="dialog" aria-modal="true" aria-labelledby="wybor-tytul" className="window window--choice" data-testid="okno" data-kind={spec.kind} data-form={spec.form} data-wonder={spec.wonder} data-turn={turn} data-options={options.length} data-card={card} data-cards={cards.length}>
        <PixelCanvas width={WINDOW.width} height={WINDOW.height} draw={windowFrame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="wybor-tytul" className="label">
            {cards.length > 1 ? 'Wróżba' : 'Co kryje ciemność?'}
          </h2>
          {cards.length > 1 && (
            <div className="omens">
              {cards.map((omen, index) => (
                <button key={index} type="button" tabIndex={-1} className="omen" data-focused={index === card} data-kind={omen.spec.kind} data-wonder={omen.spec.wonder} data-testid={`przelacz-karta-${index + 1}`} onMouseDown={keepFocus} onClick={() => onSwitch(index)}>
                  <kbd>{index + 1}</kbd> {omen.spec.wonder ? WONDER_NAMES[omen.spec.wonder] : `${KIND_NAMES[omen.spec.kind].toLowerCase()}, ${FORM_NAMES[omen.spec.form]}`}
                </button>
              ))}
            </div>
          )}
        </header>
        <div className="window__body placement">
          <PixelCanvas width={NEARBY_SIZE} height={NEARBY_SIZE} draw={paint} label="Podgląd: nowa płytka i pola wokół niej" />
          <div className="placement__side">
            <p className="placement__kind" data-kind={spec.kind}>
              {KIND_NAMES[spec.kind]}
            </p>
            <p className="placement__line">{FORM_NAMES[spec.form]}</p>
            <p className="placement__line placement__wonder" data-wonder={spec.wonder}>
              {spec.wonder && WONDER_NAMES[spec.wonder]}
            </p>
            <ul className="placement__joins">
              {JOIN_ROWS.map(({ join, name, draw }) => (
                <li key={join} data-testid={`laczy-${join}`} data-count={count(join)} data-none={count(join) === 0}>
                  <PixelCanvas width={JOIN_MARK} height={JOIN_MARK} draw={draw} /> {name} <b>{count(join)}</b>
                </li>
              ))}
            </ul>
            <p className="placement__line placement__turn" data-testid="ustawienie">
              {only ? 'jedyne ustawienie' : `ustawienie ${turn + 1} z ${options.length}`}
            </p>
            <div className="placement__buttons">
              <button type="button" tabIndex={-1} disabled={only} title="Obróć w lewo (A)" data-testid="przelacz-lewo" onMouseDown={keepFocus} onClick={() => onRotate(-1)}>
                <kbd>A</kbd>
                <PixelCanvas {...TURN_MARK} draw={TURN_PAINT.left} />
              </button>
              <button type="button" tabIndex={-1} disabled={only} title="Obróć w prawo (D)" data-testid="przelacz-prawo" onMouseDown={keepFocus} onClick={() => onRotate(1)}>
                <PixelCanvas {...TURN_MARK} draw={TURN_PAINT.right} />
                <kbd>D</kbd>
              </button>
            </div>
          </div>
        </div>
        <footer className="window__footer" data-testid="okno-stopka">
          <span className="hint">nie ma odwrotu</span>
          <button type="button" tabIndex={-1} className="hint hint--strong hint--button" data-testid="poloz" onMouseDown={keepFocus} onClick={onPlace}>
            <kbd>Enter</kbd> połóż i wejdź
          </button>
        </footer>
      </div>
    </div>
  )
}

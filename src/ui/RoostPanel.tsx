import { useCallback, useMemo } from 'react'
import { PERCH_HEAL, PLAYER_MAX_HP } from '../game/config.ts'
import { currentPlayer } from '../game/reducer.ts'
import type { GameState, Phase } from '../game/types.ts'
import { C, PLAYER_LOOKS } from '../render/palette.ts'
import { playerMark } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawFrame } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { HERO_TEXT, wayTo } from './text.ts'

const MARK = 11
const frame = (b: PixelBuffer) => drawFrame(b, C.greenLight, 82)
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface Props {
  state: GameState
  phase: Extract<Phase, { name: 'roost' }>
  onAim: (index: number) => void
  onFly: () => void
  onCancel: () => void
}

/** Papug wybiera ramię, na które poleci. Panel ma ten sam stały rozmiar i miejsce co łowy bestii. */
export function RoostPanel({ state, phase, onAim, onFly, onCancel }: Props) {
  const { options, choice } = phase
  const host = options[choice]
  const { hero, hp, cell } = state.players[host]
  const from = currentPlayer(state).cell
  const mark = useMemo(() => playerMark(host), [host])
  const paint = useCallback((buffer: PixelBuffer) => mark(buffer), [mark])
  const step = (way: number) => onAim((choice + way + options.length) % options.length)
  return (
    <div role="dialog" aria-labelledby="lot-tytul" className="window window--combat window--hunt" data-testid="okno-lotu" data-choice={choice} data-options={options.length} data-host={host}>
      <PixelCanvas width={212} height={72} draw={frame} className="window__frame" />
      <header className="window__header" data-testid="okno-naglowek">
        <h2 id="lot-tytul" className="label">
          Na czyje ramię lecisz?
        </h2>
        <span className="hunt__count">
          {choice + 1} z {options.length}
        </span>
      </header>
      <div className="window__body hunt" aria-live="polite">
        <button type="button" tabIndex={-1} className="hint hint--button" data-testid="lot-lewo" onMouseDown={keepFocus} onClick={() => step(-1)}>
          <kbd>A</kbd>
        </button>
        <PixelCanvas width={MARK} height={MARK} draw={paint} className="hunt__mark" />
        <div className="hunt__text">
          <strong style={{ color: PLAYER_LOOKS[host].hex }}>
            {PLAYER_LOOKS[host].name}: {HERO_TEXT[hero].name}
          </strong>
          <span>
            Życie {hp} z {PLAYER_MAX_HP}
            {hp < PLAYER_MAX_HP ? `, dostanie +${PERCH_HEAL}` : ''}.
          </span>
          <span>{cell.x === from.x && cell.y === from.y ? 'Tuż obok' : `Stąd: ${wayTo(from, cell)}`}</span>
        </div>
        <button type="button" tabIndex={-1} className="hint hint--button" data-testid="lot-prawo" onMouseDown={keepFocus} onClick={() => step(1)}>
          <kbd>D</kbd>
        </button>
      </div>
      <footer className="window__footer hunt__keys" data-testid="okno-stopka">
        <button type="button" tabIndex={-1} className="hint hint--strong hint--button" data-testid="lot-start" onMouseDown={keepFocus} onClick={onFly}>
          <kbd>Enter</kbd> leć (cała tura)
        </button>
        <button type="button" tabIndex={-1} className="hint hint--button" data-testid="lot-stop" onMouseDown={keepFocus} onClick={onCancel}>
          <kbd>Esc</kbd> zostań
        </button>
      </footer>
    </div>
  )
}

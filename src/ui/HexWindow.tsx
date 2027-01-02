import { useCallback, useMemo } from 'react'
import { GNOME_HEXES, PLAYER_MAX_HP } from '../game/config.ts'
import { currentPlayer } from '../game/reducer.ts'
import type { GameState, HexKind, Phase } from '../game/types.ts'
import { C, PLAYER_LOOKS } from '../render/palette.ts'
import { playerMark } from '../render/plan.ts'
import { drawSigilIcon } from '../render/spells.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawFrame } from './icons.ts'
import { PixelCanvas, type Paint } from './PixelCanvas.tsx'
import { HERO_TEXT, HEX_TEXT, wayTo } from './text.ts'

const BOOK = { width: 322, height: 128 }
const CARD = { width: 72, height: 76 }
const ICON = { width: 34, height: 26 }
const MARK = 11

const bookFrame = (b: PixelBuffer) => drawFrame(b, C.purple, 92)
const idleFrame = (b: PixelBuffer) => drawFrame(b, C.brown, 75)
const focusFrame = (b: PixelBuffer) => drawFrame(b, C.yellow, 75)
const aimFrame = (b: PixelBuffer) => drawFrame(b, C.pink, 84)
const SIGIL_PAINT: Record<HexKind, Paint> = {
  lock: (b) => drawSigilIcon(b, 'lock'),
  slow: (b) => drawSigilIcon(b, 'slow'),
  disarm: (b) => drawSigilIcon(b, 'disarm'),
  silence: (b) => drawSigilIcon(b, 'silence'),
  possess: (b) => drawSigilIcon(b, 'possess'),
}
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface BookProps {
  choice: number
  onAim: (index: number) => void
  onOpen: () => void
  onCancel: () => void
}

/** Księga klątw krasnala. Opis ma stałe miejsce pod kartami, więc przy wyborze nic się nie przesuwa. */
export function Grimoire({ choice, onAim, onOpen, onCancel }: BookProps) {
  return (
    <div className="shade shade--clear">
      <div role="dialog" aria-modal="true" aria-labelledby="ksiega-tytul" className="window window--book" data-testid="ksiega" data-choice={GNOME_HEXES[choice]}>
        <PixelCanvas {...BOOK} draw={bookFrame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="ksiega-tytul" className="label">
            Księga klątw
          </h2>
          <span>1 klątwa na turę, kosztuje 1 ruch</span>
        </header>
        <div className="window__body cards">
          {GNOME_HEXES.map((hex, index) => (
            <button
              key={hex}
              type="button"
              tabIndex={-1}
              className="card card--hex"
              data-focused={index === choice}
              data-testid={`klatwa-${hex}`}
              onMouseEnter={() => onAim(index)}
              onMouseDown={keepFocus}
              onClick={onOpen}
            >
              <PixelCanvas {...CARD} draw={index === choice ? focusFrame : idleFrame} className="card__frame" />
              <span className="card__note">
                <kbd>{index + 1}</kbd>
              </span>
              <PixelCanvas {...ICON} draw={SIGIL_PAINT[hex]} />
              <span className="card__kind">{HEX_TEXT[hex].name}</span>
            </button>
          ))}
        </div>
        <p className="book__note" aria-live="polite">
          {HEX_TEXT[GNOME_HEXES[choice]].text}
        </p>
        <footer className="window__footer" data-testid="okno-stopka">
          <span className="hint">
            <kbd>A</kbd> <kbd>D</kbd> wybierz
          </span>
          <button type="button" tabIndex={-1} className="hint hint--strong hint--button" data-testid="klatwa-rysuj" onMouseDown={keepFocus} onClick={onOpen}>
            <kbd>Enter</kbd> rysuj znak
          </button>
          <button type="button" tabIndex={-1} className="hint hint--button" data-testid="klatwa-stop" onMouseDown={keepFocus} onClick={onCancel}>
            <kbd>Esc</kbd> zamknij
          </button>
        </footer>
      </div>
    </div>
  )
}

interface AimProps {
  state: GameState
  phase: Extract<Phase, { name: 'hex' }>
  onAim: (index: number) => void
  onCast: () => void
}

/** Na kogo spadnie gotowa klątwa. Ten sam rozmiar i miejsce co inne panele wyboru. */
export function HexTarget({ state, phase, onAim, onCast }: AimProps) {
  const { options, choice, hex } = phase
  const victim = options[choice]
  const { hero, hp, cell, locked } = state.players[victim]
  const from = currentPlayer(state).cell
  const mark = useMemo(() => playerMark(victim), [victim])
  const paint = useCallback((buffer: PixelBuffer) => mark(buffer), [mark])
  const step = (way: number) => onAim((choice + way + options.length) % options.length)
  const held = state.players.findIndex((player) => player.locked)
  return (
    <div role="dialog" aria-labelledby="ofiara-tytul" className="window window--combat window--hunt" data-testid="okno-ofiary" data-hex={hex} data-choice={choice} data-options={options.length} data-victim={victim}>
      <PixelCanvas width={212} height={72} draw={aimFrame} className="window__frame" />
      <header className="window__header" data-testid="okno-naglowek">
        <h2 id="ofiara-tytul" className="label">
          {HEX_TEXT[hex].ask}
        </h2>
        <span className="hunt__count">
          {choice + 1} z {options.length}
        </span>
      </header>
      <div className="window__body hunt" aria-live="polite">
        <button type="button" tabIndex={-1} className="hint hint--button" data-testid="ofiara-lewo" onMouseDown={keepFocus} onClick={() => step(-1)}>
          <kbd>A</kbd>
        </button>
        <PixelCanvas width={MARK} height={MARK} draw={paint} className="hunt__mark" />
        <div className="hunt__text">
          <strong style={{ color: PLAYER_LOOKS[victim].hex }}>
            {PLAYER_LOOKS[victim].name}: {HERO_TEXT[hero].name}
          </strong>
          <span>
            Życie {hp} z {PLAYER_MAX_HP}. {cell.x === from.x && cell.y === from.y ? 'Tuż obok' : wayTo(from, cell)}
          </span>
          <span>{hex !== 'lock' ? HEX_TEXT[hex].short : locked ? 'Ma już kłódkę: zostanie na miejscu.' : held >= 0 ? `Spadnie z: ${PLAYER_LOOKS[held].name}.` : HEX_TEXT.lock.short}</span>
        </div>
        <button type="button" tabIndex={-1} className="hint hint--button" data-testid="ofiara-prawo" onMouseDown={keepFocus} onClick={() => step(1)}>
          <kbd>D</kbd>
        </button>
      </div>
      <footer className="window__footer hunt__keys" data-testid="okno-stopka">
        <button type="button" tabIndex={-1} className="hint hint--strong hint--button" data-testid="ofiara-rzuc" onMouseDown={keepFocus} onClick={onCast}>
          <kbd>Enter</kbd> rzuć klątwę
        </button>
      </footer>
    </div>
  )
}

/** Pasek czasu nad pergaminem: kłódkę trzeba narysować, zanim duch utopca zniknie. */
export function LockTimer({ ms }: { ms: number }) {
  return (
    <div className="lock-timer" data-testid="czas-klodki" role="timer" aria-label={`Masz ${ms / 1000} sekund na narysowanie kłódki`}>
      <span className="label">Narysuj kłódkę! {ms / 1000} sekund</span>
      <div className="timer__bar" style={{ animationDuration: `${ms}ms` }} />
    </div>
  )
}

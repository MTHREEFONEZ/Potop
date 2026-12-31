import { useCallback, useMemo } from 'react'
import { BEAST_DIE } from '../game/config.ts'
import { tileAt } from '../game/dungeon.ts'
import type { GameState, Phase } from '../game/types.ts'
import { C, PLAYER_LOOKS } from '../render/palette.ts'
import { monsterMark, playerMark } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawFrame } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { MONSTER_TEXT, wayTo } from './text.ts'

const MARK = 11
const huntFrame = (b: PixelBuffer) => drawFrame(b, C.red, 81)
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface Props {
  state: GameState
  phase: Extract<Phase, { name: 'hunt' }>
  onAim: (index: number) => void
  onRun: () => void
  onCancel: () => void
}

/**
 * Łowy: bestia wybiera, za którym pasem krwi pobiegnie. Panel ma stały rozmiar i leży nisko, bo
 * najważniejsze są same pasy: widać je na podłodze i na małej mapie.
 */
export function HuntPanel({ state, phase, onAim, onRun, onCancel }: Props) {
  const { options, choice } = phase
  const { path, victim } = options[choice]
  const goal = path[path.length - 1]
  const { monster } = tileAt(state.tiles, goal)!
  const kind = monster?.kind ?? 'rat'
  const mark = useMemo(() => (victim === null ? monsterMark(kind) : playerMark(victim)), [victim, kind])
  const paint = useCallback((buffer: PixelBuffer) => mark(buffer), [mark])
  const far = path.length - 1
  const hits = BEAST_DIE.filter((face) => face > 0)
  const step = (way: number) => onAim((choice + way + options.length) % options.length)
  return (
    <div role="dialog" aria-labelledby="lowy-tytul" className="window window--combat window--hunt" data-testid="okno-lowow" data-choice={choice} data-options={options.length} data-victim={victim}>
      <PixelCanvas width={212} height={72} draw={huntFrame} className="window__frame" />
      <header className="window__header" data-testid="okno-naglowek">
        <h2 id="lowy-tytul" className="label label--foe">
          Łowy: za kim biegniesz?
        </h2>
        <span className="hunt__count">
          {choice + 1} z {options.length}
        </span>
      </header>
      <div className="window__body hunt" aria-live="polite">
        <button type="button" tabIndex={-1} className="hint hint--button" data-testid="lowy-lewo" onMouseDown={keepFocus} onClick={() => step(-1)}>
          <kbd>A</kbd>
        </button>
        <PixelCanvas width={MARK} height={MARK} draw={paint} className="hunt__mark" />
        <div className="hunt__text">
          <strong style={victim === null ? undefined : { color: PLAYER_LOOKS[victim].hex }}>{victim === null ? MONSTER_TEXT[kind].name : `${PLAYER_LOOKS[victim].name}: rozszarp i ograb`}</strong>
          <span>{victim === null ? `Życie ${monster?.hp}. Dorzucasz kostkę do ${Math.max(...hits)}.` : 'Ledwie żyje, nie obroni się.'}</span>
          <span>{far === 0 ? 'Tuż obok' : `Trop: ${wayTo(path[0], goal)}`}</span>
        </div>
        <button type="button" tabIndex={-1} className="hint hint--button" data-testid="lowy-prawo" onMouseDown={keepFocus} onClick={() => step(1)}>
          <kbd>D</kbd>
        </button>
      </div>
      <footer className="window__footer hunt__keys" data-testid="okno-stopka">
        <button type="button" tabIndex={-1} className="hint hint--strong hint--button" data-testid="lowy-start" onMouseDown={keepFocus} onClick={onRun}>
          <kbd>Enter</kbd> biegnij (1 ruch)
        </button>
        <button type="button" tabIndex={-1} className="hint hint--button" data-testid="lowy-stop" onMouseDown={keepFocus} onClick={onCancel}>
          <kbd>Esc</kbd> czekaj
        </button>
      </footer>
    </div>
  )
}

import { useCallback } from 'react'
import { PLAYER_MAX_HP } from '../game/config.ts'
import { bodyOf, currentPlayer, currentTile, isFencing } from '../game/reducer.ts'
import type { GameState, Phase } from '../game/types.ts'
import { drawFigure } from '../render/figures.ts'
import { PLAYER_LOOKS } from '../render/palette.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { Hearts } from './Hearts.tsx'
import { drawFrame } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { HERO_TEXT, MONSTER_TEXT } from './text.ts'

const WINDOW = { width: 236, height: 128 }
const PORTRAIT = { width: 84, height: 104 }
/** Odległość oka od postaci, w jednostkach modelu, i połowa jej wzrostu. */
const AWAY = 320
const HALF = 44

/** Kliknięcie nie może odebrać grze klawiatury. */
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface Props {
  state: GameState
  phase: Extract<Phase, { name: 'handover' }>
  onReady: () => void
}

/**
 * Zmiana przy komputerze: kto teraz gra i po co. Loch czeka w ciemności, dopóki nowa osoba nie potwierdzi,
 * że już siedzi. Okno ma stały rozmiar, a jego ramka – kolor gracza.
 */
export function HandoverWindow({ state, phase, onReady }: Props) {
  const player = currentPlayer(state)
  const look = PLAYER_LOOKS[state.current]
  const attacked = phase.then.name === 'event'
  const foe = currentTile(state).monster
  const { downed, hp, candle } = player
  const body = bodyOf(player)
  const fencing = isFencing(player)
  const paintFrame = useCallback((buffer: PixelBuffer) => drawFrame(buffer, look.main, 97), [look])
  const paintHero = useCallback(
    (buffer: PixelBuffer, time: number) => {
      const lens = { x: 0, y: 0, h: HALF, fx: 0, fy: -1, focal: AWAY, horizon: PORTRAIT.height / 2, center: PORTRAIT.width / 2 }
      const figure = { hero: body, look, stance: 'idle', candle: candle && body !== 'bestia', fencing } as const
      drawFigure(buffer, lens, { x: 0, y: -AWAY, facing: Math.PI - 0.25, unit: 1 }, figure, time, { light: 1 })
    },
    [body, look, candle, fencing],
  )
  const note = attacked
    ? `${foe ? MONSTER_TEXT[foe.kind].name : 'Potwór'} atakuje! Zaraz trzeba będzie robić uniki.`
    : phase.then.name === 'rise'
      ? 'Siły wróciły: wstajesz z ziemi.'
      : downed
        ? 'Leżysz. W tej turze odzyskasz 1 życie.'
        : 'Usiądź przy komputerze i graj.'
  return (
    <div className="shade shade--handover">
      <div role="dialog" aria-modal="true" aria-labelledby="zmiana-tytul" className="window window--handover" data-testid="okno-zmiany" data-player={state.current} data-attacked={attacked}>
        <PixelCanvas {...WINDOW} draw={paintFrame} className="window__frame" />
        <PixelCanvas {...PORTRAIT} draw={paintHero} fps={12} className="handover__hero" />
        <div className="handover__text">
          <span className={attacked ? 'label label--foe' : 'label'}>{attacked ? 'Broni się' : 'Teraz gra'}</span>
          <h2 id="zmiana-tytul" className="handover__name" style={{ color: look.hex }}>
            {look.name}
          </h2>
          <span>{HERO_TEXT[player.hero].name}</span>
          <Hearts size="large" hp={hp} max={PLAYER_MAX_HP} lost={0} />
          <p className="handover__note">{note}</p>
          <button type="button" tabIndex={-1} className="hint hint--strong hint--button" data-testid="gotowe" onMouseDown={keepFocus} onClick={onReady}>
            <kbd>Enter</kbd> {attacked ? 'bronię się' : 'gram'}
          </button>
        </div>
      </div>
    </div>
  )
}

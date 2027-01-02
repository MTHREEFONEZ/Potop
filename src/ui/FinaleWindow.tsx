import { useCallback, useContext, useEffect, useState, type CSSProperties } from 'react'
import { TREASURE } from '../game/config.ts'
import { HUMAN, winnerOf } from '../game/reducer.ts'
import type { GameState } from '../game/types.ts'
import { C, PLAYER_LOOKS } from '../render/palette.ts'
import { monsterMark } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { isKey, turnOf, useKeyboard } from './hooks.ts'
import { drawFrame, drawIcon, STAR } from './icons.ts'
import { PausedContext } from './paused.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { SprayText } from './SprayText.tsx'
import { HERO_TEXT, pointsText } from './text.ts'

/** Szerokość okna i kolumny gracza, zależnie od tego, ilu ich gra. */
const LAYOUT = [
  { width: 260, column: 112 },
  { width: 260, column: 112 },
  { width: 306, column: 92 },
  { width: 350, column: 80 },
  { width: 366, column: 64 },
  { width: 366, column: 56 },
  { width: 350, column: 80 },
  { width: 350, column: 80 },
] as const
/** Siedmiu i ośmiu graczy stoi w dwóch rzędach po czterech. */
const HEIGHT = { one: 150, two: 212 } as const
const frame = (b: PixelBuffer) => drawFrame(b, C.orange, 97)
const star = drawIcon(STAR)
const boss = monsterMark('zeber')

/** Liczenie punktów, w ms od otwarcia okna: najpierw skrzynie, potem skarb bossa, a na końcu wynik. */
const COUNT = { chests: 400, chest: 110, treasure: 1700, result: 2300 } as const
const TICK = 50

const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface Props {
  state: GameState
  onAgain: () => void
  onMenu: () => void
}

/** Kto wygrał. Kto grał bez rywali, pokonał sam loch. */
function resultOf(state: GameState, winner: number | null): string {
  if (state.players.length === 1) return 'LOCH POKONANY!'
  if (winner === null) return 'REMIS!'
  if (winner === state.bot) return 'WYGRYWA BOT!'
  return state.bot !== null && winner === HUMAN ? 'WYGRYWASZ!' : `WYGRYWA GRACZ ${winner + 1}!`
}

/** Koniec gry: punkty wszystkich graczy i zwycięzca. Wszystko ma stałe miejsce od początku, więc przy liczeniu nic nie skacze. */
export function FinaleWindow({ state, onAgain, onMenu }: Props) {
  const paused = useContext(PausedContext)
  const [passed, setPassed] = useState(0)
  const [button, setButton] = useState<0 | 1>(1)
  const done = passed >= COUNT.result
  useEffect(() => {
    if (done || paused) return
    const timer = setInterval(() => setPassed((now) => now + TICK), TICK)
    return () => clearInterval(timer)
  }, [done, paused])
  const act = useCallback((which: 0 | 1) => (which === 1 ? onAgain() : onMenu()), [onAgain, onMenu])

  useKeyboard((event) => {
    if (paused || event.ctrlKey || event.metaKey || event.altKey) return
    const confirm = event.key === 'Enter' || event.code === 'Space'
    if (confirm || event.key === 'Tab' || event.key.startsWith('Arrow')) event.preventDefault()
    if (event.repeat) return
    if (confirm) {
      // Pierwsze naciśnięcie tylko kończy liczenie, żeby nikt nie przegapił wyniku.
      if (done) act(button)
      else setPassed(COUNT.result)
    } else if (turnOf(event) !== 0 || event.key === 'Tab') setButton(button === 1 ? 0 : 1)
    else if (event.key === 'Escape' || isKey(event, 'Q')) onMenu()
  })

  const winner = winnerOf(state)
  const { width, column } = LAYOUT[state.players.length - 1]
  const rows = state.players.length > 6 ? 'two' : 'one'
  return (
    <div className="shade">
      <div role="dialog" aria-modal="true" aria-labelledby="final-tytul" className="window window--finale" style={{ '--w': width, '--column': column } as CSSProperties} data-rows={rows} data-testid="okno" data-winner={winner ?? 'remis'} data-done={done}>
        <PixelCanvas width={width} height={HEIGHT[rows]} draw={frame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="final-tytul" className="label">
            Zeber pokonany. Koniec gry!
          </h2>
        </header>
        <div className="finale" data-tight={rows === 'one' && state.players.length > 5}>
          {state.players.map((player, index) => {
            const treasure = index === state.current ? TREASURE : 0
            const chests = player.points - treasure
            const counted = Math.max(0, Math.min(chests, Math.floor((passed - COUNT.chests) / COUNT.chest)))
            const taken = passed >= COUNT.treasure
            return (
              <section key={index} className="finale__player" data-won={done && winner === index} data-testid={`wynik-${index}`} data-points={player.points} aria-label={`${PLAYER_LOOKS[index].name}: ${pointsText(player.points)}`}>
                <h3 className="label" style={{ color: PLAYER_LOOKS[index].hex }}>
                  {PLAYER_LOOKS[index].name}
                </h3>
                <p className="finale__hero">{HERO_TEXT[player.hero].name}</p>
                <p className="finale__row">
                  <PixelCanvas width={STAR.width} height={STAR.height} draw={star} />
                  <span>skrzynie</span>
                  <b>{counted}</b>
                </p>
                <p className="finale__row" data-none={treasure === 0}>
                  <PixelCanvas width={9} height={9} draw={boss} />
                  <span>{state.players.length > 2 ? 'skarb' : 'skarb Zebera'}</span>
                  <b>{treasure > 0 && taken ? pointsText(treasure) : treasure > 0 ? '' : '–'}</b>
                </p>
                <p className="finale__total">{pointsText(counted + (taken ? treasure : 0))}</p>
              </section>
            )
          })}
        </div>
        <div className="finale__result" aria-live="polite">
          {done && <SprayText text={resultOf(state, winner)} color={winner === null ? '#cbdbfc' : PLAYER_LOOKS[winner].hex} size={2} />}
        </div>
        <footer className="window__footer" data-testid="okno-stopka">
          {(['Menu główne', 'Zagraj jeszcze raz'] as const).map((text, index) => (
            <button
              key={text}
              type="button"
              tabIndex={-1}
              className="finale__button"
              data-focused={button === index}
              data-testid={index === 1 ? 'jeszcze-raz' : 'do-menu'}
              onMouseMove={() => setButton(index as 0 | 1)}
              onMouseDown={keepFocus}
              onClick={() => act(index as 0 | 1)}
            >
              {text}
            </button>
          ))}
        </footer>
      </div>
    </div>
  )
}

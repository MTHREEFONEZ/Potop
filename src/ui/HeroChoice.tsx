import { useContext, useEffect, useMemo, useRef, type CSSProperties } from 'react'
import { PARADE, paradeTimes } from '../game/config.ts'
import { HEROES } from '../game/reducer.ts'
import type { GameState, HeroKind } from '../game/types.ts'
import { PLAYER_LOOKS } from '../render/palette.ts'
import { JOKE } from '../render/parade.ts'
import { riteLayout, RiteView, slotOf, type RitePhase } from '../render/rite.ts'
import { PixelBuffer } from '../render/spray.ts'
import { PausedContext } from './paused.ts'
import { HERO_TEXT } from './text.ts'

const FPS = 30

/** Kliknięcie w interfejs nie może odebrać grze klawiatury. */
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface Props {
  state: GameState
  phase: RitePhase
  width: number
  height: number
  onAim: (hero: HeroKind) => void
  onPick: () => void
  onCancel: () => void
  onSkip: () => void
}

/** Wybór postaci nad workiem: od ducha, który w niego wstępuje, aż po przebudzenie w lochu. */
export function HeroChoice({ state, phase, width, height, onAim, onPick, onCancel, onSkip }: Props) {
  const layout = useMemo(() => riteLayout(width, height), [width, height])
  const px = (value: number) => `calc(var(--px) * ${Math.round(value)})`
  return (
    <div className="rite" data-testid="obrzed">
      <RiteCanvas state={state} phase={phase} width={width} height={height} />
      {phase.name === 'parade' && <Credits state={state} phase={phase} onSkip={onSkip} />}
      {phase.name === 'heroes' && (
        <div data-testid="wybor" data-choice={phase.choice}>
          <Skills phase={phase} bot={phase.chosen.length === state.bot} bottom={px(height - layout.top + 2)} />
          {phase.plan === null && (
            <>
              {HEROES.filter((hero) => !phase.chosen.includes(hero)).map((hero) => {
                const slot = slotOf(hero, phase.choice)
                // Tej z tyłu koła nie widać zza wybranej.
                if (slot === null) return null
                const wide = (slot === 0 ? 84 : 66) * layout.scale
                const place: CSSProperties = {
                  left: px(layout.center + slot * Math.sin((Math.PI * 2) / HEROES.length) * layout.reach - wide / 2),
                  top: px(layout.top),
                  width: px(wide),
                  height: px(layout.ground - layout.top - (slot === 0 ? 0 : 40 * layout.scale)),
                }
                return (
                  <button
                    key={hero}
                    type="button"
                    tabIndex={-1}
                    className="rite__hero"
                    style={place}
                    aria-label={slot === 0 ? `${HERO_TEXT[hero].name}: wybierz` : HERO_TEXT[hero].name}
                    data-testid={`postac-${hero}`}
                    onMouseDown={keepFocus}
                    onClick={slot === 0 ? onPick : () => onAim(hero)}
                  />
                )
              })}
              <footer className="rite__keys" data-testid="obrzed-klawisze">
                <button type="button" tabIndex={-1} className="hint hint--button" data-testid="wroc" onMouseDown={keepFocus} onClick={onCancel}>
                  <kbd>Esc</kbd> wróć
                </button>
                <span className="hint">
                  <kbd>A</kbd> <kbd>D</kbd> zmień postać
                </span>
                <button type="button" tabIndex={-1} className="hint hint--strong hint--button" data-testid="wybierz" onMouseDown={keepFocus} onClick={onPick}>
                  <kbd>Enter</kbd> biorę
                </button>
              </footer>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** Napisy nad przedstawieniem postaci: kto jest kim, a przy grobie słowa psa spawacza. Każdy sam się pojawia i znika. */
function Credits({ state, phase, onSkip }: { state: GameState; phase: Extract<RitePhase, { name: 'parade' }>; onSkip: () => void }) {
  const times = paradeTimes(phase)
  const shown = (from: number, long: number): CSSProperties => ({ animationDelay: `${Math.round(from)}ms`, animationDuration: `${Math.round(long)}ms` })
  return (
    <div data-testid="przedstawienie">
      {state.players.map(({ hero }, index) => {
        const look = PLAYER_LOOKS[index]
        return (
          <p key={index} className="credit" data-side={index % 2 ? 'right' : 'left'} style={shown(PARADE.look + times.face * (index + 0.17), times.face * 0.76)}>
            <span className="credit__player" style={{ color: look.hex }}>
              {look.name}
              {state.bot === index && ' (bot)'}
            </span>
            <span className="credit__hero">{HERO_TEXT[hero].name}</span>
          </p>
        )
      })}
      {phase.joke &&
        JOKE.map(([at, text], index) => (
          <p key={at} className="subtitle" style={shown(times.jokes + at, (JOKE[index + 1]?.[0] ?? PARADE.joke + 250) - at)}>
            {text}
          </p>
        ))}
      {phase.joke && (
        <p className="subtitle subtitle--crash" style={shown(times.falls + 250, 1400)}>
          …AAAAAAAA!
        </p>
      )}
      <p className="sr-only">Nad grobem: tu leży Zeber, poległ w walce z rodem papugów. Krwią dopisano: on żyje!</p>
      <button type="button" tabIndex={-1} className="hint hint--button credit__skip" data-testid="pomin" onMouseDown={keepFocus} onClick={onSkip}>
        <kbd>Enter</kbd> pomiń
      </button>
    </div>
  )
}

/** Imię i umiejętności postaci, która wisi nad workiem. Miejsce jest stałe, więc nic nie skacze. */
function Skills({ phase, bot, bottom }: { phase: Extract<RitePhase, { name: 'heroes' }>; bot: boolean; bottom: string }) {
  const { name, skills } = HERO_TEXT[phase.choice]
  const look = PLAYER_LOOKS[phase.chosen.length]
  return (
    <section key={phase.choice} className="rite__text" style={{ bottom }} data-testid="umiejetnosci" aria-live="polite">
      <h2 className="label">
        <span style={{ color: look.hex }}>
          {look.name}
          {bot && ' (bot)'}:
        </span>{' '}
        {name}
      </h2>
      <dl className="skills">
        {skills.map(({ name: skill, text }) => (
          <div key={skill}>
            <dt>{skill}</dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

function RiteCanvas({ state, phase, width, height }: Pick<Props, 'state' | 'phase' | 'width' | 'height'>) {
  const ref = useRef<HTMLCanvasElement>(null)
  const paused = useContext(PausedContext)
  const shown = useRef({ state, phase, paused })
  useEffect(() => {
    shown.current = { state, phase, paused }
  }, [state, phase, paused])
  /** Zegar sceny; w pauzie stoi razem z odliczaniem etapów. */
  const clock = useRef({ phaseId: -1, began: 0, time: 0 })

  useEffect(() => {
    const canvas = ref.current!
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    const buffer = new PixelBuffer(width, height)
    const view = new RiteView(width, height)
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)')
    let last = performance.now()
    let drawn = -Infinity
    let frame = requestAnimationFrame(function loop(now) {
      frame = requestAnimationFrame(loop)
      const { state, phase, paused } = shown.current
      const time = clock.current
      if (!paused) time.time += Math.max(0, now - last)
      last = now
      if (time.phaseId !== state.phaseId) {
        time.phaseId = state.phaseId
        time.began = time.time
      }
      if (now - drawn < 1000 / FPS - 4) return
      drawn = now
      view.draw(buffer, { phase, players: state.players, elapsed: time.time - time.began, time: time.time / 1000, still: calm.matches })
      buffer.flush(ctx)
    })
    return () => cancelAnimationFrame(frame)
  }, [width, height])

  return <canvas ref={ref} className="vista pixels" aria-hidden="true" />
}

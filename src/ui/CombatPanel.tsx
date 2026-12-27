import { useCallback, type ReactNode } from 'react'
import { DODGE_TIME_MS, RAT_HP } from '../game/config.ts'
import { currentTile } from '../game/reducer.ts'
import type { GameState, Phase } from '../game/types.ts'
import { C, type Color } from '../render/palette.ts'
import { hash2, type PixelBuffer } from '../render/spray.ts'
import { Hearts } from './Hearts.tsx'
import { drawDie, drawFrame, drawKeycap, SMALL_HEART_SIZE, type DieOwner } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { damageText } from './text.ts'

const DIE = 34
const panelFrame = (b: PixelBuffer) => drawFrame(b, C.rose, 80)

type Tone = 'plain' | 'good' | 'bad'

interface View {
  /** Lewe pole o stałym rozmiarze: klawisz albo kostka. */
  symbol: ReactNode
  title: string
  detail: ReactNode
  tone: Tone
}

function describe(phase: Phase, ratDead: boolean): View {
  switch (phase.name) {
    case 'event':
      return {
        symbol: <Keycap letter="!" color={C.rose} />,
        title: phase.again ? 'Szczur wciąż tu jest!' : 'Atakuje cię szczur!',
        detail: 'Szykuj się do uników. Wciskaj klawisze, które zobaczysz.',
        tone: 'bad',
      }
    case 'dodge':
      return {
        symbol: <Keycap letter={phase.key} color={C.yellow} testId="klawisz" />,
        title: `Unik ${phase.attack} z ${phase.total}`,
        detail: 'Wciśnij ten klawisz, zanim minie czas!',
        tone: 'plain',
      }
    case 'dodgeResult': {
      const dodged = phase.outcome === 'dodged'
      const last = phase.attack === phase.total
      return {
        symbol: <Keycap letter={phase.key} color={dodged ? C.green : C.red} />,
        title: dodged ? (last ? 'Wszystkie uniki udane!' : 'Unik!') : phase.outcome === 'tooSlow' ? 'Za wolno!' : 'Zły klawisz!',
        detail: dodged ? (last ? 'To ty zaczynasz walkę.' : 'Szczur atakuje dalej…') : 'Szczur zadaje cios jako pierwszy.',
        tone: dodged ? 'good' : 'bad',
      }
    }
    case 'playerRoll':
      return {
        symbol: <Die owner="player" face={6} />,
        title: 'Twój atak',
        detail: (
          <>
            <kbd>Spacja</kbd> rzuć kością
          </>
        ),
        tone: 'plain',
      }
    case 'playerRolling':
      return { symbol: <Die owner="player" face={phase.face} rolling />, title: 'Rzucasz kością…', detail: 'Ile wypadnie, tyle zadasz obrażeń.', tone: 'plain' }
    case 'playerStrike':
      return { symbol: <Die owner="player" face={phase.face} />, title: 'Tniesz sztyletem!', detail: 'Ostrze już leci w stronę szczura.', tone: 'plain' }
    case 'playerHit':
      return {
        symbol: <Die owner="player" face={phase.face} />,
        title: `Zadajesz ${damageText(phase.face)}!`,
        detail: ratDead ? 'Szczur pokonany!' : 'Teraz kolej szczura.',
        tone: 'good',
      }
    case 'ratRolling':
      return { symbol: <Die owner="rat" face={phase.face} rolling />, title: 'Atak szczura', detail: 'Szczur rzuca swoją kostką…', tone: 'plain' }
    case 'ratStrike':
      return { symbol: <Die owner="rat" face={phase.face} />, title: 'Szczur skacze!', detail: 'Rzuca się na ciebie z pazurami.', tone: 'bad' }
    case 'ratHit':
      return phase.face === 0
        ? { symbol: <Die owner="rat" face={0} />, title: 'Pudło!', detail: 'Szczur kłapie zębami w powietrze.', tone: 'good' }
        : { symbol: <Die owner="rat" face={phase.face} />, title: `Tracisz ${phase.face} HP!`, detail: `Pazury szczura zadają ci ${damageText(phase.face)}.`, tone: 'bad' }
    default:
      return { symbol: null, title: '', detail: '', tone: 'plain' }
  }
}

interface Props {
  state: GameState
  onRoll: () => void
}

/**
 * Panel walki. Nagłówek, treść i pasek czasu mają stałe miejsce i wymiary, więc
 * między unikami, rzutami i wynikami nic w nim nie skacze.
 */
export function CombatPanel({ state, onRoll }: Props) {
  const { phase, phaseId } = state
  const hp = currentTile(state).rat?.hp ?? 0
  const view = describe(phase, hp === 0)
  const waiting = phase.name === 'playerRoll'

  return (
    <div
      role="dialog"
      aria-labelledby="walka-tytul"
      className={waiting ? 'window window--combat window--click' : 'window window--combat'}
      data-testid="panel-walki"
      onClick={waiting ? onRoll : undefined}
    >
      <PixelCanvas width={196} height={64} draw={panelFrame} className="window__frame" />
      <header className="window__header" data-testid="walka-naglowek">
        <h2 id="walka-tytul" className="label label--rat">
          Agresywny szczur
        </h2>
        <div data-testid="zycie-szczura" data-hp={hp} role="img" aria-label={`Życie szczura: ${hp} z ${RAT_HP}`}>
          <Hearts size={SMALL_HEART_SIZE} hp={hp} max={RAT_HP} lost={phase.name === 'playerHit' ? phase.face : 0} />
        </div>
      </header>
      <div className="window__body combat">
        <div className="combat__symbol">{view.symbol}</div>
        <div className="combat__text" data-tone={view.tone} aria-live="assertive">
          <strong data-testid="walka-wynik">{view.title}</strong>
          <span>{view.detail}</span>
        </div>
      </div>
      <footer className="window__footer timer" data-testid="walka-stopka">
        {phase.name === 'dodge' && (
          <div key={phaseId} className="timer__bar" style={{ animationDuration: `${DODGE_TIME_MS}ms` }} />
        )}
      </footer>
    </div>
  )
}

function Keycap({ letter, color, testId }: { letter: string; color: Color; testId?: string }) {
  const paint = useCallback((buffer: PixelBuffer, unit: number) => drawKeycap(buffer, unit, color), [color])
  return (
    <div className="keycap">
      <PixelCanvas width={DIE} height={DIE} draw={paint} />
      <span data-testid={testId}>{letter}</span>
    </div>
  )
}

function Die({ owner, face, rolling = false }: { owner: DieOwner; face: number; rolling?: boolean }) {
  const paint = useCallback(
    (buffer: PixelBuffer, unit: number, time: number) => {
      if (!rolling) {
        drawDie(buffer, unit, owner, face, 0)
        return
      }
      // Turlanie: przypadkowe ścianki, coraz wolniej, a na końcu właściwy wynik.
      const t = Math.min(1, time / 0.72)
      const step = Math.floor(18 * (1 - (1 - t) ** 2))
      const faces = owner === 'player' ? 6 : 3
      const shown = Math.floor(hash2(step, 7) * faces) + (owner === 'player' ? 1 : 0)
      drawDie(buffer, unit, owner, t >= 1 ? face : shown, (1 - t) ** 2 * 11)
    },
    [owner, face, rolling],
  )
  return <PixelCanvas width={DIE} height={DIE} draw={paint} fps={rolling ? 30 : 0} label={rolling ? undefined : `Kostka: ${face || 'pudło'}`} />
}

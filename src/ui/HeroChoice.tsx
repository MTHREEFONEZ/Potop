import { useCallback, useMemo } from 'react'
import { HEROES } from '../game/reducer.ts'
import type { GameState, HeroKind, Phase, PlayerIndex } from '../game/types.ts'
import { drawFigure } from '../render/figures.ts'
import { C, pack, PLAYER_LOOKS, sheer } from '../render/palette.ts'
import { SKETCH_FPS } from '../render/model.ts'
import { hash2, type PixelBuffer } from '../render/spray.ts'
import { drawFrame } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { HERO_TEXT } from './text.ts'

const WINDOW = { width: 292, height: 168 }
const CARD = { width: 90, height: 91 }
/** Postać oglądana z daleka, na wysokości pasa; razem z piórami ma się zmieścić na karcie. */
const LENS = { x: 0, y: 0, h: 45, fx: 0, fy: -1, focal: 228, horizon: 52, center: CARD.width / 2 }
const PLACE = { x: 0, y: -300, unit: 1 }
/** Tak szybko wybrana postać obraca się wokół siebie, w radianach na sekundę. */
const SPIN = 0.8

/** Czarna dama jest ciemna i prześwituje, więc za nią stoi blada mgła. */
const FOG = pack('#7fa6b8')

/** Kliknięcie w interfejs nie może odebrać grze klawiatury. */
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface Props {
  state: GameState
  phase: Extract<Phase, { name: 'heroes' }>
  onAim: (hero: HeroKind) => void
  onPick: () => void
  onCancel: () => void
}

/** Przed grą każdy gracz po kolei wybiera postać. Okno i opis umiejętności mają stały rozmiar. */
export function HeroChoice({ state, phase, onAim, onPick, onCancel }: Props) {
  const { player, choice } = phase
  const look = PLAYER_LOOKS[player]
  const frame = useMemo(() => (buffer: PixelBuffer) => drawFrame(buffer, look.light, 93), [look])
  const taken = player === 1 ? state.players[0].hero : null
  return (
    <div className="shade">
      <div role="dialog" aria-modal="true" aria-labelledby="postac-tytul" className="window window--heroes" data-testid="okno" data-player={player} data-choice={choice}>
        <PixelCanvas {...WINDOW} draw={frame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="postac-tytul" className="label" style={{ color: look.hex }}>
            {look.name}: kim zagrasz?
          </h2>
        </header>
        <div className="heroes">
          {HEROES.map((hero, index) => (
            <HeroCard key={hero} hero={hero} player={player} focused={hero === choice} taken={hero === taken} testId={`przelacz-${index + 1}`} onAim={() => onAim(hero)} />
          ))}
        </div>
        <dl className="skills" data-testid="umiejetnosci">
          {HERO_TEXT[choice].skills.map(({ name, text }) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <footer className="window__footer" data-testid="okno-stopka">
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
      </div>
    </div>
  )
}

interface CardProps {
  hero: HeroKind
  player: PlayerIndex
  focused: boolean
  /** Czy pierwszy gracz wziął już tę postać; drugi i tak może ją wybrać. */
  taken: boolean
  testId: string
  onAim: () => void
}

function HeroCard({ hero, player, focused, taken, testId, onAim }: CardProps) {
  const look = PLAYER_LOOKS[player]
  const paint = useCallback(
    (buffer: PixelBuffer, time: number) => {
      if (hero === 'dama') drawSpotlight(buffer, FOG, focused ? 0.62 : 0.34)
      else if (focused) drawSpotlight(buffer, look.main, 0.34)
      drawFigure(
        buffer,
        LENS,
        { ...PLACE, facing: Math.PI + (focused ? time * SPIN : 0.3) },
        { hero, look, stance: focused ? 'show' : 'idle', candle: true, fencing: focused && hero === 'kmicic' },
        time,
        { light: focused ? 1 : 0.66 },
      )
      drawFrame(buffer, focused ? C.yellow : C.greyDark, 94)
    },
    [hero, look, focused],
  )
  return (
    <button type="button" tabIndex={-1} className="hero" data-focused={focused} data-testid={testId} data-hero={hero} onMouseDown={keepFocus} onClick={onAim}>
      <PixelCanvas {...CARD} draw={paint} fps={focused ? 24 : SKETCH_FPS} />
      <span className="hero__name">{HERO_TEXT[hero].name}</span>
      {taken && (
        <span className="hero__owner" style={{ color: PLAYER_LOOKS[0].hex }}>
          {PLAYER_LOOKS[0].name}
        </span>
      )}
    </button>
  )
}

/** Plama sprayu za postacią i kałuża światła pod jej stopami. */
function drawSpotlight(buffer: PixelBuffer, color: number, strength: number): void {
  const { width, height } = buffer
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const back = 1 - Math.hypot((x - width / 2) / (width * 0.46), (y - height * 0.5) / (height * 0.6))
      const floor = 1 - Math.hypot((x - width / 2) / (width * 0.34), (y - height + 6) / 7)
      const thick = Math.max(back * 0.5, floor * 0.9)
      // Grube ziarna, takie jak w lochu.
      if (thick > 0 && hash2(Math.floor(x / 3), Math.floor(y / 3)) < thick) buffer.set(x, y, sheer(color, strength))
    }
  }
}

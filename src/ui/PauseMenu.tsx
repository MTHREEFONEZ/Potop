import { useState } from 'react'
import { C } from '../render/palette.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { isKey, turnOf, useKeyboard } from './hooks.ts'
import { drawFrame } from './icons.ts'
import { MetalText } from './MetalText.tsx'
import { PausedContext } from './paused.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { DEFAULTS, fit, LIMITS, type Settings } from './settings.ts'
import { StoneSlider } from './StoneSlider.tsx'
import { Arrowhead } from './TitlePointer.tsx'

const WINDOW = { width: 212, height: 124 }
const frame = (b: PixelBuffer) => drawFrame(b, C.green, 95)

const SLIDERS: readonly { name: keyof Settings; label: string }[] = [
  { name: 'mouse', label: 'Czułość myszy' },
  { name: 'keys', label: 'Obrót klawiszami A / D' },
]

interface Props {
  settings: Settings
  onChange: (settings: Settings) => void
  onResume: () => void
  /** Same opcje, bez pauzy: „Wróć" od razu zamyka okno. */
  optionsOnly?: boolean
  playSound?: () => void
}

/** Pauza: wznowienie gry i opcje. Oba widoki mieszczą się w tym samym oknie o stałym rozmiarze. */
export function PauseMenu({ settings, onChange, onResume, optionsOnly = false, playSound }: Props) {
  const [view, setView] = useState<'menu' | 'options'>(optionsOnly ? 'options' : 'menu')
  const [focused, setFocused] = useState(0)
  const open = (next: 'menu' | 'options', focus = 0) => {
    setView(next)
    setFocused(focus)
  }
  const select = (index: number) => {
    if (focused === index) return
    playSound?.()
    setFocused(index)
  }
  const reset = () => {
    playSound?.()
    onChange(DEFAULTS)
  }
  const back = () => {
    playSound?.()
    if (optionsOnly) onResume()
    else open('menu', 1)
  }
  const actions = view === 'menu' ? [onResume, () => open('options')] : [null, null, reset, back]

  useKeyboard((event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    // Klawisze obsługuje okno, więc suwak pod kursorem nie może ruszyć się drugi raz.
    if (event.key.startsWith('Arrow') || event.code === 'Space' || event.key === 'Enter' || event.key === 'Tab') event.preventDefault()
    const side = turnOf(event)
    if (view === 'options' && focused < SLIDERS.length && side !== 0) {
      const { name } = SLIDERS[focused]
      onChange({ ...settings, [name]: fit(settings[name] + side * LIMITS.step) })
      return
    }
    if (event.repeat) return
    const step = isKey(event, 'W') || event.key === 'ArrowUp' ? -1 : isKey(event, 'S') || event.key === 'ArrowDown' ? 1 : event.key === 'Tab' ? (event.shiftKey ? -1 : 1) : 0
    if (step !== 0) select((focused + step + actions.length) % actions.length)
    else if (event.key === 'Enter' || event.code === 'Space') actions[focused]?.()
    else if (event.key === 'Escape') {
      if (view === 'options') back()
      else onResume()
    }
  })

  const button = (index: number, text: string, testId: string) => (
    <button
      type="button"
      tabIndex={-1}
      className={view === 'options' ? 'title__button' : 'menu__button'}
      aria-label={text}
      data-focused={focused === index}
      data-testid={testId}
      onMouseMove={() => select(index)}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => actions[index]?.()}
    >
      {view === 'options' ? (
        <>
          {focused === index && <Arrowhead />}
          <MetalText text={text} />
        </>
      ) : text}
    </button>
  )

  return (
    <div className="shade shade--pause">
      <div role="dialog" aria-modal="true" aria-labelledby="pauza-tytul" className="window window--pause" data-testid="okno-pauzy" data-view={view}>
        <PixelCanvas {...WINDOW} draw={frame} className="window__frame" />
        <header className="window__header" data-testid="pauza-naglowek">
          <h2 id="pauza-tytul" className="label">
            {view === 'menu' ? 'Pauza' : 'Opcje'}
          </h2>
        </header>
        {view === 'menu' ? (
          <div className="menu">
            {button(0, 'Wznów grę', 'wznow')}
            {button(1, 'Opcje', 'opcje')}
          </div>
        ) : (
          <div className="menu menu--options">
            {SLIDERS.map(({ name, label }, index) => (
              <label key={name} className="slider" data-focused={focused === index} onMouseMove={() => select(index)}>
                <span>{label}</span>
                <output data-testid={`wartosc-${name}`}>{settings[name]}%</output>
                <StoneSlider
                  testId={`suwak-${name}`}
                  value={settings[name]}
                  onChange={(value) => onChange({ ...settings, [name]: value })}
                />
              </label>
            ))}
            <PausedContext value={false}>
              <div className="menu__row">
                {button(2, 'Domyślne', 'domyslne')}
                {button(3, 'Wróć', 'wroc-do-pauzy')}
              </div>
            </PausedContext>
          </div>
        )}
        <footer className="window__footer hint" data-testid="pauza-stopka">
          <span>
            <kbd>W</kbd> <kbd>S</kbd> wybór
          </span>
          <span>{view === 'menu' ? <><kbd>Enter</kbd> zatwierdź</> : <><kbd>A</kbd> <kbd>D</kbd> zmiana</>}</span>
          <span>
            <kbd>Esc</kbd> {view === 'menu' ? 'graj' : 'wróć'}
          </span>
        </footer>
      </div>
    </div>
  )
}

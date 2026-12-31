import { useEffect, useRef, useState } from 'react'
import { DURATION } from '../game/config.ts'
import { CastleView } from '../render/castle.ts'
import { HEX } from '../render/palette.ts'
import { PixelBuffer } from '../render/spray.ts'
import { isKey, turnOf, useKeyboard } from './hooks.ts'
import { SprayText } from './SprayText.tsx'

const FPS = 30
/** Tyle ms widok wyłania się z mroku. */
const DAWN = 1100

const wantsStillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface VistaProps {
  /** Etap przed grą: skarpa, upadek albo ciemność za wyborem postaci. */
  stage: 'title' | 'plunge' | 'heroes'
  width: number
  height: number
}

/** Zamek w Kamieńcu za ekranem tytułowym. Zasłania loch, dopóki gra się nie zacznie. */
export function Vista({ stage, width, height }: VistaProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const clock = useRef({ stage, since: 0 })
  useEffect(() => {
    clock.current = { stage, since: performance.now() }
  }, [stage])

  useEffect(() => {
    const canvas = ref.current!
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')!
    const buffer = new PixelBuffer(width, height)
    const view = new CastleView(width, height)
    let last = -Infinity
    let frame = requestAnimationFrame(function loop(now) {
      frame = requestAnimationFrame(loop)
      // Mały zapas: przy 60 Hz co druga klatka, a nie co trzecia.
      if (now - last < 1000 / FPS - 4) return
      last = now
      const { stage, since } = clock.current
      const spent = Math.max(0, now - since)
      const falling = stage === 'title' ? null : stage === 'plunge' ? spent : DURATION.plunge + spent
      view.draw(buffer, now / 1000, { falling, veil: Math.max(0, 1 - spent / DAWN), still: wantsStillness() })
      buffer.flush(ctx)
    })
    return () => cancelAnimationFrame(frame)
  }, [width, height])

  return <canvas ref={ref} className="vista pixels" role="img" aria-label="Zamek w Kamieńcu Podolskim o zmierzchu" data-testid="zamek" />
}

interface TitleProps {
  /** Ziemia już się zapada: przyciski znikają, a napis ucieka w górę. */
  falling: boolean
  /** Nad ekranem leży okno opcji i to ono słucha klawiatury. */
  covered: boolean
  onStart: () => void
  onOptions: () => void
}

/** Ekran tytułowy: napis i dwa przyciski. */
export function TitleScreen({ falling, covered, onStart, onOptions }: TitleProps) {
  const [focused, setFocused] = useState(0)
  const entries = [
    { text: 'Graj', testId: 'graj', act: onStart },
    { text: 'Opcje', testId: 'opcje-tytul', act: onOptions },
  ]

  useKeyboard((event) => {
    if (falling || covered || event.ctrlKey || event.metaKey || event.altKey) return
    if (event.key === 'Tab') event.preventDefault()
    if (event.repeat) return
    const back = turnOf(event) === -1 || isKey(event, 'W') || event.key === 'ArrowUp'
    const next = turnOf(event) === 1 || isKey(event, 'S') || event.key === 'ArrowDown'
    if (back || next || event.key === 'Tab') setFocused((focused + 1) % entries.length)
    else if (event.key === 'Enter' || event.code === 'Space') {
      // Inaczej przeglądarka kliknęłaby jeszcze raz przycisk pod fokusem.
      event.preventDefault()
      entries[focused].act()
    }
  })

  return (
    <div className="title" data-falling={falling} data-testid="tytul">
      <h1 className="title__name">
        <SprayText text="POTOP" color={HEX.green} size={5} />
      </h1>
      {!falling && !covered && (
        <nav className="title__menu">
          {entries.map(({ text, testId, act }, index) => (
            <button
              key={testId}
              type="button"
              tabIndex={-1}
              className="menu__button"
              data-focused={focused === index}
              data-testid={testId}
              onMouseMove={() => setFocused(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={act}
            >
              {text}
            </button>
          ))}
        </nav>
      )}
    </div>
  )
}

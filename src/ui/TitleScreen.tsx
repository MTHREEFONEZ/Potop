import { useEffect, useRef, useState } from 'react'
import { DURATION } from '../game/config.ts'
import { CastleView } from '../render/castle.ts'
import { pack } from '../render/palette.ts'
import { hash2, PixelBuffer } from '../render/spray.ts'
import { type Scale, turnOf, useKeyboard, walkOf } from './hooks.ts'
import { MetalText } from './MetalText.tsx'
import { PixelCanvas } from './PixelCanvas.tsx'
import { Arrowhead, StoneCursor } from './TitlePointer.tsx'
import './title.css'

const FPS = 30

const wantsStillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

interface VistaProps {
  stage: 'plunge' | 'heroes'
  width: number
  height: number
}

/** Po wybraniu gry zdjęcie ustępuje animacji upadku w lochu. */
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
      const falling = stage === 'plunge' ? spent : DURATION.plunge + spent
      view.draw(buffer, now / 1000, { falling, still: wantsStillness() })
      buffer.flush(ctx)
    })
    return () => cancelAnimationFrame(frame)
  }, [width, height])

  return <canvas ref={ref} className="vista pixels" aria-hidden="true" />
}

interface TitleProps {
  scale: Scale
  /** Ziemia już się zapada: przyciski znikają, a napis ucieka w górę. */
  falling: boolean
  /** Nad ekranem leży okno opcji i to ono słucha klawiatury. */
  covered: boolean
  onStart: () => void
  onOptions: () => void
  playSound: () => void
}

const glow = [0, ...['#0b0402', '#160703', '#210b04', '#2d1005'].map(pack)]
const sparks = ['#491509', '#8e280b', '#d84c11', '#ff9b37'].map(pack)
const dither = [0.125, 0.625, 0.875, 0.375]

function drawEmbers(buffer: PixelBuffer, time: number) {
  const { width, height } = buffer
  // Szachownica 2 × 2 między pasami czterech odcieni poświaty.
  for (let y = 0; y < height * 0.4; y++) {
    for (let x = 0; x < width; x++) {
      const light = 4 - 10 * y / height - 14 * (x / width - 0.45) ** 2
      const shade = Math.floor(light + dither[(y % 2) * 2 + x % 2])
      if (shade > 0) buffer.set(x, height - 1 - y, glow[shade])
    }
  }

  for (let i = 0; i < width / 7; i++) {
    const age = (time / (5 + hash2(i, 1) * 6) + hash2(i, 2)) % 1
    const x = Math.floor(hash2(i, 3) * width + age * 10 + Math.sin(i + age * 9) * 2)
    const y = height - 1 - Math.floor(age * height * (0.32 + hash2(i, 4) * 0.68))
    const heat = Math.floor((1 - age) * 3 + hash2(i, Math.floor(time * 4)))
    buffer.set(x, y, sparks[heat])
    if (heat === 3 && i % 3 === 0) buffer.set(x, y + 1, sparks[1])
  }
}

type Page = 'main' | 'credits' | 'exit' | 'closed'

export function TitleScreen({ scale, falling, covered, onStart, onOptions, playSound }: TitleProps) {
  const [page, setPage] = useState<Page>('main')
  const [focused, setFocused] = useState(0)
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    active.current?.focus({ preventScroll: true })
  }, [page, focused, covered])

  const open = (next: Page, index = 0) => {
    setPage(next)
    setFocused(index)
  }
  const back = () => open('main', page === 'credits' ? 2 : 3)
  const exit = () => {
    window.close()
    // Zwykłej karty przeglądarka może nie pozwolić zamknąć skryptem.
    open('closed')
  }
  const menus = {
    main: [
      { text: 'Graj', testId: 'graj', act: onStart },
      { text: 'Opcje', testId: 'opcje-tytul', act: onOptions },
      { text: 'Autorzy', testId: 'autorzy', act: () => open('credits') },
      { text: 'Wyjście', testId: 'wyjscie', act: () => open('exit') },
    ],
    credits: [{ text: 'Wróć', testId: 'wroc-autorzy', act: back }],
    exit: [
      { text: 'Nie', testId: 'anuluj-wyjscie', act: back },
      { text: 'Tak', testId: 'potwierdz-wyjscie', act: exit },
    ],
    closed: [{ text: 'Wróć', testId: 'wroc-wyjscie', act: back }],
  }
  const entries = menus[page]
  const select = (index: number) => {
    if (index === focused) return
    playSound()
    setFocused(index)
  }
  const activate = (index: number) => {
    playSound()
    setFocused(index)
    entries[index].act()
  }

  useKeyboard((event) => {
    if (falling || covered || event.ctrlKey || event.metaKey || event.altKey) return
    const step = event.key === 'Tab' ? (event.shiftKey ? -1 : 1) : turnOf(event) || -walkOf(event)
    const confirm = event.key === 'Enter' || event.code === 'Space'
    if (step || confirm) event.preventDefault()
    if (event.repeat) return
    if (step) select((focused + step + entries.length) % entries.length)
    else if (confirm) activate(focused)
    else if (event.key === 'Escape' && page !== 'main') {
      playSound()
      back()
    }
  })

  return (
    <div className="title" data-falling={falling} data-testid="tytul">
      <div className="title__backdrop">
        <img src="/kamieniec-podolski.png" alt="Zamek w Kamieńcu Podolskim" draggable={false} data-testid="zamek" />
        <PixelCanvas className="title__embers" width={scale.width} height={Math.ceil(scale.height * 0.45)} draw={drawEmbers} fps={wantsStillness() ? 0 : 12} />
      </div>
      <h1 className="title__name" aria-label="POTOP">
        <MetalText text="POTOP" />
        <svg viewBox="0 0 200 14" shapeRendering="crispEdges" aria-hidden="true">
          <path fill="#863817" d="M0 7l77-1 6-2 10 3-10 3-6-2zM200 7l-77-1-6-2-10 3 10 3 6-2z" />
          <path fill="#e39343" d="M15 7l66-1v1zM185 7l-66-1v1zM85 7l6-3 6 3-6 3zM115 7l-6-3-6 3 6 3z" />
          <path fill="#521807" stroke="#dc7c2d" d="M100 1l7 6-7 6-7-6z" />
          <path fill="#ec4810" d="M100 3l4 4-4 4-4-4z" />
          <path fill="#ffda77" d="M100 3v4h-4z" />
        </svg>
      </h1>
      {!falling && !covered && (
        <nav className="title__menu" aria-label="Menu główne">
          <div className="title__info" aria-live="polite">
            {page === 'credits' && <>Autor gry<strong>MTHREEFONEZ</strong></>}
            {page === 'exit' && 'Zakończyć grę?'}
            {page === 'closed' && 'Możesz teraz zamknąć kartę.'}
          </div>
          {entries.map(({ text, testId }, index) => (
            <button
              key={testId}
              ref={focused === index ? active : null}
              type="button"
              tabIndex={focused === index ? 0 : -1}
              className="title__button"
              aria-label={text}
              data-focused={focused === index}
              data-testid={testId}
              onMouseMove={() => select(index)}
              onFocus={() => select(index)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => activate(index)}
            >
              {focused === index && <Arrowhead />}
              <MetalText text={text} />
            </button>
          ))}
        </nav>
      )}
      {!falling && <StoneCursor />}
    </div>
  )
}

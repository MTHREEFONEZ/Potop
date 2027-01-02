import { useEffect, useRef, useState } from 'react'
import { CastleView, vistaMargin, vistaPixel } from '../render/castle.ts'
import { pack, PLAYER_LOOKS, sheer } from '../render/palette.ts'
import { hash2, PixelBuffer } from '../render/spray.ts'
import { type Scale, turnOf, useKeyboard, walkOf } from './hooks.ts'
import { MetalText } from './MetalText.tsx'
import { Arrowhead, StoneCursor } from './TitlePointer.tsx'
import './title.css'

const FPS = 30

const wantsStillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Zdjęcie wczytuje się raz, przy starcie gry. */
let photo: Promise<HTMLImageElement> | null = null
const loadPhoto = (): Promise<HTMLImageElement> =>
  (photo ??= new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = reject
    image.src = '/kamieniec-podolski.png'
  }))

/** Siatka tej sceny, gęstsza niż w lochu. */
const gridOf = ({ pixel, width, height }: Scale) => {
  const fine = vistaPixel(height * pixel, window.devicePixelRatio || 1)
  return { fine, wide: Math.ceil((width * pixel) / fine), tall: Math.ceil((height * pixel) / fine) }
}

const EMBER = pack('#d8440f')
const sparks = ['#491509', '#8e280b', '#d84c11', '#ff9b37'].map(pack)
const dither = [0.125, 0.625, 0.875, 0.375]

/** Żar bijący z dołu i iskry. Rysuje się na obrazie zamku, bo osobna warstwa na cały ekran zabierała połowę klatek. */
function drawEmbers(buffer: PixelBuffer, time: number, power: number) {
  const { width, height } = buffer
  const tall = height * 0.45
  // Szachownica 2 × 2 między pasami czterech odcieni poświaty.
  for (let y = 0; y < tall * 0.4; y++) {
    for (let x = 0; x < width; x++) {
      const light = 4 - (10 * y) / tall - 14 * (x / width - 0.45) ** 2
      const shade = Math.floor(light + dither[(y % 2) * 2 + (x % 2)])
      if (shade > 0) buffer.set(x, height - 1 - y, sheer(EMBER, shade * 0.055 * power))
    }
  }
  for (let i = 0; i < width / 11; i++) {
    const age = (time / (5 + hash2(i, 1) * 6) + hash2(i, 2)) % 1
    const x = Math.floor(hash2(i, 3) * width + age * 10 + Math.sin(i + age * 9) * 2)
    const y = height - 1 - Math.floor(age * tall * (0.32 + hash2(i, 4) * 0.68))
    const heat = Math.floor((1 - age) * 3 + hash2(i, Math.floor(time * 4)))
    buffer.set(x, y, sheer(sparks[heat], power))
    if (heat === 3 && i % 3 === 0) buffer.set(x, y + 1, sheer(sparks[1], power))
  }
}

interface VistaProps {
  scale: Scale
  /** Czy skarpa już się zapada. */
  falling: boolean
}

/** Widok ze skarpy na zamek. Jedna scena pod menu i podczas upadku, więc ziemia zapada się dokładnie tam, gdzie gracz stał. */
export function Vista({ scale, falling }: VistaProps) {
  const ref = useRef<HTMLCanvasElement>(null)
  const since = useRef<number | null>(null)
  const { fine, wide, tall } = gridOf(scale)
  const margin = vistaMargin(tall)

  useEffect(() => {
    since.current = falling ? performance.now() : null
  }, [falling])

  useEffect(() => {
    const canvas = ref.current!
    canvas.width = wide + margin * 2
    canvas.height = tall + margin * 2
    const ctx = canvas.getContext('2d')!
    const buffer = new PixelBuffer(canvas.width, canvas.height)
    let frame = 0
    let gone = false
    void loadPhoto().then((image) => {
      if (gone) return
      const view = new CastleView(canvas.width, canvas.height, margin, image)
      const begun = performance.now()
      let last = -Infinity
      frame = requestAnimationFrame(function loop(now) {
        frame = requestAnimationFrame(loop)
        const still = wantsStillness()
        // Kołysanie kamery przesuwa gotowy obraz w każdej klatce ekranu, a plany rysują się od nowa rzadziej.
        const { x, y, roll } = view.swayAt(now / 1000, still)
        canvas.style.transform = `translate(${x * fine}px, ${y * fine}px) rotate(${roll}rad)`
        // Mały zapas: przy 60 Hz co druga klatka, a nie co trzecia.
        if (now - last < 1000 / FPS - 4) return
        last = now
        const start = since.current
        const falling = start === null ? null : Math.max(0, now - start)
        const veil = Math.max(0, 1 - (now - begun) / 900)
        view.draw(buffer, now / 1000, { falling, veil, still })
        const heat = falling === null ? 1 - veil : Math.max(0, 1 - falling / 500)
        if (heat > 0) drawEmbers(buffer, still ? 0 : now / 1000, heat)
        buffer.flush(ctx)
      })
    })
    return () => {
      gone = true
      cancelAnimationFrame(frame)
    }
  }, [wide, tall, margin, fine])

  return (
    <div className="castle">
      <canvas
        ref={ref}
        className="castle__view pixels"
        style={{ left: -margin * fine, top: -margin * fine, width: (wide + margin * 2) * fine, height: (tall + margin * 2) * fine }}
        role="img"
        aria-label="Zamek w Kamieńcu Podolskim"
        data-testid="zamek"
      />
    </div>
  )
}

interface TitleProps {
  /** Ziemia już się zapada: przyciski znikają, a napis ucieka w górę. */
  falling: boolean
  /** Nad ekranem leży okno opcji i to ono słucha klawiatury. */
  covered: boolean
  /** `players` – ilu ludzi gra na zmianę przy tym komputerze; bez tej liczby gra się z botem. */
  onStart: (players?: number) => void
  onOptions: () => void
  playSound: () => void
}

type Page = 'main' | 'local' | 'credits' | 'exit' | 'closed'

interface Entry {
  text: string
  testId: string
  act: () => void
  /** Tylu graczy: przy napisie stoją ich kolory. */
  players?: number
}

export function TitleScreen({ falling, covered, onStart, onOptions, playSound }: TitleProps) {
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
  const back = () => open('main', page === 'local' ? 1 : page === 'credits' ? 3 : 4)
  const exit = () => {
    window.close()
    // Zwykłej karty przeglądarka może nie pozwolić zamknąć skryptem.
    open('closed')
  }
  const menus: Record<Page, Entry[]> = {
    main: [
      { text: 'Graj', testId: 'graj', act: () => onStart() },
      { text: 'Gra lokalna', testId: 'gra-lokalna', act: () => open('local', 1) },
      { text: 'Opcje', testId: 'opcje-tytul', act: onOptions },
      { text: 'Autorzy', testId: 'autorzy', act: () => open('credits') },
      { text: 'Wyjście', testId: 'wyjscie', act: () => open('exit') },
    ],
    local: [
      ...PLAYER_LOOKS.map((_, i) => ({ text: i === 0 ? '1 gracz' : `${i + 1} graczy`, testId: `graczy-${i + 1}`, act: () => onStart(i + 1), players: i + 1 })),
      { text: 'Wróć', testId: 'wroc-lokalna', act: back },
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
    else if (page === 'local' && /^[1-8]$/.test(event.key)) activate(Number(event.key) - 1)
    else if (event.key === 'Escape' && page !== 'main') {
      playSound()
      back()
    }
  })

  return (
    <div className="title" data-falling={falling} data-testid="tytul">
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
        <nav className="title__menu" data-page={page} aria-label="Menu główne">
          <div className="title__info" aria-live="polite">
            {page === 'local' && 'Ilu graczy? Gracie na zmianę.'}
            {page === 'credits' && <>Autor gry<strong>MTHREEFONEZ</strong></>}
            {page === 'exit' && 'Zakończyć grę?'}
            {page === 'closed' && 'Możesz teraz zamknąć kartę.'}
          </div>
          {entries.map(({ text, testId, players = 0 }, index) => (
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
              {players > 0 && (
                <span className="title__colors" aria-hidden="true">
                  {PLAYER_LOOKS.slice(0, players).map(({ name, hex }) => (
                    <i key={name} style={{ background: hex }} />
                  ))}
                </span>
              )}
            </button>
          ))}
        </nav>
      )}
      {!falling && <StoneCursor />}
    </div>
  )
}

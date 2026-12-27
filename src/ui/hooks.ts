import { createContext, useContext, useEffect, useReducer, useRef, useState } from 'react'
import { createGame, phaseDuration, reduce } from '../game/reducer.ts'

/** Adres z ?seed=123 pozwala zagrać dwa razy dokładnie tę samą partię. */
function readSeed(): number {
  const seed = new URLSearchParams(window.location.search).get('seed')
  return seed === null ? Math.floor(Math.random() * 2 ** 31) : Number(seed) | 0
}

/** Stan gry i odliczanie etapów, które kończą się same. */
export function useGame() {
  const [state, dispatch] = useReducer(reduce, undefined, () => createGame(readSeed()))
  const { phase, phaseId } = state

  useEffect(() => {
    const duration = phaseDuration(phase)
    if (duration === null) return
    const timer = setTimeout(() => dispatch({ type: 'phaseEnd', phaseId }), duration)
    return () => clearTimeout(timer)
  }, [phase, phaseId])

  return [state, dispatch] as const
}

/** Mniej więcej tyle „pikseli sztuki" ma ekran na wysokość: im więcej, tym drobniejszy obraz. */
const ART_HEIGHT = 300
/** Tyle jednostek interfejsu musi się zmieścić na wysokość, bo takie są największe okna. */
const UI_HEIGHT = 224

export interface Scale {
  /** Rozmiar obrazu w pikselach sztuki. */
  width: number
  height: number
  /** Bok jednego piksela sztuki w pikselach CSS. */
  pixel: number
  /** Bok jednostki, w której mierzymy interfejs, w pikselach CSS. */
  unit: number
}

function measure(): Scale {
  const ratio = window.devicePixelRatio || 1
  const tall = window.innerHeight * ratio
  // Oba boki to całkowite liczby pikseli ekranu, żeby siatka była równa, a litery ostre.
  const pixel = Math.max(2, Math.round(tall / ART_HEIGHT)) / ratio
  const unit = Math.max(2, Math.floor(tall / UI_HEIGHT)) / ratio
  return {
    pixel,
    unit,
    width: Math.ceil(window.innerWidth / pixel),
    height: Math.ceil(window.innerHeight / pixel),
  }
}

/** Ile pikseli sztuki przypada na jednostkę interfejsu. */
export const DensityContext = createContext(1)
export const useDensity = (): number => useContext(DensityContext)

export function useScale(): Scale {
  const [scale, setScale] = useState(measure)
  useEffect(() => {
    const update = () => setScale(measure())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return scale
}

/** Jeden nasłuch klawiatury dla całej gry; zawsze woła najnowszą wersję funkcji. */
export function useKeyboard(handler: (event: KeyboardEvent) => void): void {
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => latest.current(event)
    window.addEventListener('keydown', listen)
    return () => window.removeEventListener('keydown', listen)
  }, [])
}

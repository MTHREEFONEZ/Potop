import { useEffect, useReducer, useRef, useState } from 'react'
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

/** Tyle „pikseli sztuki" ma mieć ekran na wysokość – jak na obrazku wzorcowym. */
const ART_HEIGHT = 119

export interface Scale {
  /** Rozmiar obrazu w pikselach sztuki. */
  width: number
  height: number
  /** Bok jednego piksela sztuki w pikselach CSS. */
  pixel: number
}

function measure(): Scale {
  const ratio = window.devicePixelRatio || 1
  // Bok piksela sztuki to całkowita liczba pikseli ekranu, żeby siatka była równa.
  const pixel = Math.max(2, Math.round((window.innerHeight * ratio) / ART_HEIGHT)) / ratio
  return {
    pixel,
    width: Math.ceil(window.innerWidth / pixel),
    height: Math.ceil(window.innerHeight / pixel),
  }
}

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

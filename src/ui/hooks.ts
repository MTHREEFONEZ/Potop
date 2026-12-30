import { useCallback, useEffect, useReducer, useRef, useState, type RefObject } from 'react'
import { createGame, phaseDuration, reduce } from '../game/reducer.ts'
import type { Camera } from '../render/camera.ts'

/** Adres z ?seed=123 pozwala zagrać dwa razy dokładnie tę samą partię. */
function readSeed(): number {
  const seed = new URLSearchParams(window.location.search).get('seed')
  return seed === null ? Math.floor(Math.random() * 2 ** 31) : Number(seed) | 0
}

/** Stan gry i odliczanie etapów, które kończą się same. */
export function useGame() {
  const [state, dispatch] = useReducer(reduce, undefined, () => createGame(readSeed()))
  const { phaseId } = state
  const duration = phaseDuration(state.phase)

  // Etap może się zmieniać w trakcie (np. przybywa wciśniętych klawiszy), ale czas biegnie dalej.
  useEffect(() => {
    if (duration === null) return
    const timer = setTimeout(() => dispatch({ type: 'phaseEnd', phaseId }), duration)
    return () => clearTimeout(timer)
  }, [duration, phaseId])

  return [state, dispatch] as const
}

/**
 * Najmniej tyle pikseli gry ma ekran na wysokość – klasyczne 320×180. Większa liczba
 * daje drobniejszy obraz. Z jednej siatki korzysta wszystko: loch, dłonie, ikony i okna.
 */
const ART_HEIGHT = 180

export interface Scale {
  /** Rozmiar obrazu w pikselach gry. */
  width: number
  height: number
  /** Bok jednego piksela gry w pikselach CSS. */
  pixel: number
}

function measure(): Scale {
  const ratio = window.devicePixelRatio || 1
  // Bok to całkowita liczba pikseli ekranu, żeby siatka była równa, a litery ostre.
  const pixel = Math.max(2, Math.floor((window.innerHeight * ratio) / ART_HEIGHT)) / ratio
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

/** Czy wciśnięto dany klawisz – według nadrukowanej litery albo jego miejsca na klawiaturze. */
export const isKey = (event: KeyboardEvent, letter: string): boolean =>
  event.key.toUpperCase() === letter || event.code === `Key${letter}`

/** −1 dla klawiszy obrotu w lewo, 1 dla obrotu w prawo, 0 dla reszty. */
export const turnOf = (event: KeyboardEvent): -1 | 0 | 1 =>
  isKey(event, 'A') || event.key === 'ArrowLeft' ? -1 : isKey(event, 'D') || event.key === 'ArrowRight' ? 1 : 0

/** 1 dla klawiszy marszu do przodu, −1 dla cofania się, 0 dla reszty. */
export const walkOf = (event: KeyboardEvent): -1 | 0 | 1 =>
  isKey(event, 'W') || event.key === 'ArrowUp' ? 1 : isKey(event, 'S') || event.key === 'ArrowDown' ? -1 : 0

type Movement = 'left' | 'right' | 'ahead' | 'back'

function movementOf(event: KeyboardEvent): Movement | null {
  const turn = turnOf(event)
  if (turn !== 0) return turn < 0 ? 'left' : 'right'
  const walk = walkOf(event)
  return walk === 0 ? null : walk > 0 ? 'ahead' : 'back'
}

/** Dopóki gracz trzyma klawisz, idzie (W i S) albo obraca głowę (A i D). */
export function useMoving(camera: Camera, active: boolean): void {
  const held = useRef(new Set<Movement>())
  useEffect(() => {
    const keys = held.current
    const between = (less: Movement, more: Movement): -1 | 0 | 1 => (!active || keys.has(less) === keys.has(more) ? 0 : keys.has(more) ? 1 : -1)
    const update = () => {
      camera.turn(between('left', 'right'))
      camera.walk(between('back', 'ahead'))
    }
    const press = (event: KeyboardEvent) => {
      const movement = movementOf(event)
      if (!movement || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
      keys.add(movement)
      update()
    }
    const release = (event: KeyboardEvent) => {
      const movement = movementOf(event)
      if (movement && keys.delete(movement)) update()
    }
    // Puszczenia klawisza poza oknem gry już nie usłyszymy.
    const forget = () => {
      keys.clear()
      update()
    }
    update()
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', forget)
    return () => {
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', forget)
    }
  }, [camera, active])
}

/**
 * Chwytanie kursora: po kliknięciu w loch mysz obraca głowę bez trzymania przycisku.
 * Esc oddaje kursor. Na czas okien (`paused`) gra oddaje go sama i potem bierze z powrotem.
 */
export function useMouseGrab(target: RefObject<HTMLElement | null>, paused: boolean): readonly [boolean, () => void] {
  const [grabbed, setGrabbed] = useState(false)
  const wanted = useRef(false)
  const pausedRef = useRef(paused)

  const grab = useCallback(() => {
    const element = target.current
    if (!element?.requestPointerLock || document.pointerLockElement === element) return
    wanted.current = true
    // Przeglądarka może odmówić (np. tuż po Esc). Zostaje wtedy przeciąganie i klawisze.
    Promise.resolve(element.requestPointerLock()).catch(() => (wanted.current = false))
  }, [target])

  useEffect(() => {
    const sync = () => {
      const now = document.pointerLockElement !== null && document.pointerLockElement === target.current
      setGrabbed(now)
      if (!now && !pausedRef.current) wanted.current = false
    }
    document.addEventListener('pointerlockchange', sync)
    return () => document.removeEventListener('pointerlockchange', sync)
  }, [target])

  useEffect(() => {
    pausedRef.current = paused
    if (!paused && wanted.current) grab()
    else if (paused && document.pointerLockElement) document.exitPointerLock()
  }, [paused, grab])

  return [grabbed, grab]
}

/** Jeden nasłuch klawiatury dla całej gry; zawsze woła najnowszą wersję funkcji. */
function useKeys(type: 'keydown' | 'keyup', handler: (event: KeyboardEvent) => void): void {
  const latest = useRef(handler)
  useEffect(() => {
    latest.current = handler
  })
  useEffect(() => {
    const listen = (event: KeyboardEvent) => latest.current(event)
    window.addEventListener(type, listen)
    return () => window.removeEventListener(type, listen)
  }, [type])
}

export const useKeyboard = (handler: (event: KeyboardEvent) => void): void => useKeys('keydown', handler)
export const useKeyRelease = (handler: (event: KeyboardEvent) => void): void => useKeys('keyup', handler)

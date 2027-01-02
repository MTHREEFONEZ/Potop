import { useCallback, useEffect, useReducer, useRef, useState, type Dispatch, type RefObject } from 'react'
import { createGame, isBotTurn, phaseDuration, reduce } from '../game/reducer.ts'
import type { Action, GameState } from '../game/types.ts'
import { botMove } from '../game/bot.ts'
import type { Camera } from '../render/camera.ts'

/** Adres z ?seed=123 pozwala zagrać dwa razy dokładnie tę samą partię. */
function readSeed(): number {
  const seed = new URLSearchParams(window.location.search).get('seed')
  return seed === null ? Math.floor(Math.random() * 2 ** 31) : Number(seed) | 0
}

/** Stan gry i odliczanie etapów, które kończą się same. W pauzie odliczanie stoi. */
export function useGame(paused: boolean) {
  const [state, dispatch] = useReducer(reduce, undefined, () => createGame(readSeed()))
  const { phaseId } = state
  const duration = phaseDuration(state.phase)
  /** Ile ms bieżącego etapu minęło przed ostatnią pauzą. */
  const spent = useRef({ phaseId, ms: 0 })

  // Etap może się zmieniać w trakcie (np. przybywa wciśniętych klawiszy), ale czas biegnie dalej.
  useEffect(() => {
    if (spent.current.phaseId !== phaseId) spent.current = { phaseId, ms: 0 }
    if (duration === null || paused) return
    const clock = spent.current
    const began = performance.now()
    const timer = setTimeout(() => dispatch({ type: 'phaseEnd', phaseId }), Math.max(0, duration - clock.ms))
    return () => {
      clearTimeout(timer)
      clock.ms += performance.now() - began
    }
  }, [duration, phaseId, paused])

  return [state, dispatch] as const
}

/** Gdy bot utknie po drodze, po tylu ms gra i tak idzie dalej. */
const STUCK = 7000

/** Gracz komputerowy: po każdej zmianie w grze zastanawia się, podchodzi tam, gdzie trzeba, i robi swój ruch. W pauzie czeka. */
export function useBot(state: GameState, dispatch: Dispatch<Action>, camera: Camera, paused: boolean): void {
  useEffect(() => {
    const move = !paused && isBotTurn(state) ? botMove(state) : null
    camera.send(move?.walk ?? null)
    if (!move) return
    const began = performance.now()
    let timer = setTimeout(function act() {
      if (camera.arrived || performance.now() - began > STUCK) dispatch(move.action)
      else timer = setTimeout(act, 30)
    }, move.after)
    return () => clearTimeout(timer)
  }, [state, dispatch, camera, paused])
}

/**
 * Najmniej tyle pikseli gry ma ekran na wysokość. Większa liczba
 * daje drobniejszy obraz. Z jednej siatki korzysta wszystko: loch, dłonie, ikony i okna.
 */
const ART_HEIGHT = 180

/**
 * I najmniej tyle na szerokość. Na pełnym ekranie (16:9) sama wysokość dałaby większy piksel
 * niż w zwykłym oknie przeglądarki, a z nim większe ikony. Z tą granicą rozmiar zostaje taki sam.
 */
const ART_WIDTH = 360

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
  const pixel = Math.max(2, Math.floor(Math.min(window.innerHeight / ART_HEIGHT, window.innerWidth / ART_WIDTH) * ratio)) / ratio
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

/** Klawisze + i −, także te z klawiatury numerycznej i bez Shifta. */
export const zoomStep = (event: KeyboardEvent): 1 | -1 | 0 =>
  event.key === '+' || event.key === '=' ? 1 : event.key === '-' || event.key === '_' ? -1 : 0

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

/** Dopóki gracz trzyma klawisz, idzie (W i S) albo obraca głowę (A i D). Kto nie ma tury (`walks`), tylko się rozgląda. */
export function useMoving(camera: Camera, active: boolean, walks = true): void {
  const held = useRef(new Set<Movement>())
  useEffect(() => {
    const keys = held.current
    const between = (less: Movement, more: Movement): -1 | 0 | 1 => (!active || keys.has(less) === keys.has(more) ? 0 : keys.has(more) ? 1 : -1)
    const update = () => {
      camera.turn(between('left', 'right'))
      camera.walk(walks ? between('back', 'ahead') : 0)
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
  }, [camera, active, walks])
}

/** Po tylu ms od Esc przeglądarka znów pozwala chwycić kursor. */
const RETRY_GRAB = 1400
/** Tyle ms po puszczeniu klawisza Esc, którym zamknięto okno, gra czeka z chwytaniem kursora… */
const AFTER_ESC = 120
/** …a jeśli przeglądarka odbierze go mimo to w tym czasie, to wciąż ten sam Esc, a nie prośba o pauzę. */
const SPENT_ESC = 900

/**
 * Chwytanie kursora: po kliknięciu w loch mysz obraca głowę bez trzymania przycisku.
 * Na czas okien (`paused`) gra oddaje go sama i potem bierze z powrotem. Gdy odbiera go
 * przeglądarka (Esc albo inne okno), woła `onLost`; samego Esc gra wtedy nie słyszy.
 * Esc, który gra usłyszała, zamknął jakieś okno: kursor wraca dopiero po jego puszczeniu,
 * bo inaczej ten sam klawisz od razu by go odebrał i otworzyłby pauzę.
 */
export function useMouseGrab(target: RefObject<HTMLElement | null>, paused: boolean, onLost: () => void): readonly [boolean, () => void] {
  const [grabbed, setGrabbed] = useState(false)
  const wanted = useRef(false)
  const pausedRef = useRef(paused)
  /** Czy to gra właśnie oddaje kursor. */
  const releasing = useRef(false)
  const lost = useRef(onLost)
  useEffect(() => {
    lost.current = onLost
  })

  const esc = useRef({ down: false, at: -Infinity })
  const later = useRef(0)

  const grab = useCallback(() => {
    const element = target.current
    if (!element?.requestPointerLock || document.pointerLockElement === element) return
    wanted.current = true
    if (esc.current.down) return
    const ask = () => Promise.resolve(element.requestPointerLock())
    // Tuż po Esc przeglądarka odmawia, więc po chwili pytamy jeszcze raz. Potem zostaje przeciąganie i klawisze.
    ask().catch(() =>
      setTimeout(() => {
        if (!pausedRef.current && wanted.current) ask().catch(() => (wanted.current = false))
      }, RETRY_GRAB),
    )
  }, [target])

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key === 'Escape') esc.current = { down: true, at: performance.now() }
    }
    const lift = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      esc.current = { down: false, at: performance.now() }
      clearTimeout(later.current)
      later.current = window.setTimeout(() => {
        if (!pausedRef.current && wanted.current) grab()
      }, AFTER_ESC)
    }
    // Puszczenia klawisza w innym oknie nie usłyszymy.
    const leave = () => (esc.current.down = false)
    window.addEventListener('keydown', press, true)
    window.addEventListener('keyup', lift, true)
    window.addEventListener('blur', leave)
    return () => {
      clearTimeout(later.current)
      window.removeEventListener('keydown', press, true)
      window.removeEventListener('keyup', lift, true)
      window.removeEventListener('blur', leave)
    }
  }, [grab])

  useEffect(() => {
    const sync = () => {
      const now = document.pointerLockElement !== null && document.pointerLockElement === target.current
      setGrabbed(now)
      if (now) {
        // Okno mogło się otworzyć, zanim przeglądarka oddała kursor grze.
        if (pausedRef.current) release()
        return
      }
      const own = releasing.current
      releasing.current = false
      if (pausedRef.current) return
      if (own || esc.current.down || performance.now() - esc.current.at < SPENT_ESC) grab()
      else lost.current()
    }
    const release = () => {
      releasing.current = true
      document.exitPointerLock()
    }
    document.addEventListener('pointerlockchange', sync)
    return () => document.removeEventListener('pointerlockchange', sync)
  }, [target, grab])

  useEffect(() => {
    pausedRef.current = paused
    if (!paused && wanted.current) grab()
    else if (paused && document.pointerLockElement) {
      releasing.current = true
      document.exitPointerLock()
    }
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

import { useEffect, useRef, type Dispatch, type PointerEvent } from 'react'
import { MOUSE_QUARTER } from '../game/config.ts'
import { canCrawl, currentPlayer, isBotTurn } from '../game/reducer.ts'
import type { Action, GameState } from '../game/types.ts'
import type { Camera } from '../render/camera.ts'
import { QUARTER } from '../render/gaze.ts'
import { SceneRenderer } from '../render/scene.ts'

interface Props {
  state: GameState
  camera: Camera
  /** Oczy własnej postaci, gdy tura jest cudza. */
  body: Camera
  /** Czy w cudzej turze patrzymy oczami własnej postaci, a nie z góry na tego, kto gra. */
  inside: boolean
  width: number
  height: number
  /** Czy gra trzyma kursor: wtedy sam ruch myszy obraca głowę. */
  grabbed: boolean
  /** W pauzie czas w lochu stoi. */
  paused: boolean
  onGrab: () => void
  dispatch: Dispatch<Action>
}

/** Ruch myszy o mniej pikseli to kliknięcie, a nie przeciąganie. */
const DRAG_START = 6
/** Przeglądarki czasem zgłaszają jeden ogromny skok myszy; większych ruchów nie bierzemy na serio. */
const MAX_JUMP = 250

/** Widok lochu: płótno, pętla animacji i rozglądanie się myszą. */
export function SceneView({ state, camera, body, inside, width, height, grabbed, paused, onGrab, dispatch }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const reticleRef = useRef<HTMLDivElement>(null)
  const rendererRef = useRef<SceneRenderer | null>(null)
  const stateRef = useRef(state)
  const pausedRef = useRef(paused)
  const pressRef = useRef<{ x: number; y: number; dragging: boolean } | null>(null)

  const insideRef = useRef(inside)
  const watching = isBotTurn(state)

  useEffect(() => {
    stateRef.current = state
    pausedRef.current = paused
    insideRef.current = inside
  }, [state, paused, inside])

  useEffect(() => {
    const canvas = canvasRef.current!
    const renderer = new SceneRenderer(canvas, camera, body)
    rendererRef.current = renderer
    /** Reguły gry wiedzą tylko tyle, na które przejście gracz patrzy, który próg przekracza i czy dostrzegł zjawę. */
    const report = (seen: GameState) => {
      // W cudzej turze o wszystkim decyduje ten, kto gra.
      if (isBotTurn(seen)) return
      const { name } = seen.phase
      if (name === 'scareWarning' && camera.spotted) dispatch({ type: 'spot' })
      else if (name === 'explore' && camera.crossing !== null) {
        dispatch({ type: 'forward', dir: camera.crossing })
        camera.crossed()
      } else if ((name === 'explore' || name === 'scareWarning' || canCrawl(seen)) && camera.aim !== currentPlayer(seen).dir) dispatch({ type: 'face', dir: camera.aim })
    }
    /** Ile czasu gra przestała w pauzach. */
    let idle = 0
    let last = 0
    let frame = requestAnimationFrame(function loop(now) {
      if (pausedRef.current) idle += now - last
      last = now
      renderer.inside = insideRef.current
      // W pauzie zegar stoi, więc obraz powstaje od nowa tylko po zmianie rozmiaru okna.
      if (renderer.render(stateRef.current, now - idle) && !pausedRef.current) {
        report(stateRef.current)
        if (reticleRef.current) reticleRef.current.dataset.on = String(Boolean(renderer.hotspotAt(canvas.width / 2, canvas.height / 2)))
      }
      frame = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(frame)
  }, [camera, body, dispatch])

  useEffect(() => {
    rendererRef.current?.resize(width, height)
  }, [width, height])

  const looking = watching ? inside : state.phase.name === 'explore' || state.phase.name === 'walk' || state.phase.name === 'scareWarning' || canCrawl(state)

  useEffect(() => {
    if (!grabbed) return
    const onMove = (event: MouseEvent) => {
      const jump = (moved: number) => Math.max(-MAX_JUMP, Math.min(MAX_JUMP, moved))
      lookBy(camera, jump(event.movementX), jump(event.movementY))
    }
    const onDown = () => {
      const { width, height } = canvasRef.current!
      const { name } = stateRef.current.phase
      // Schwytany kursor nie trafi w przycisk rzutu, więc kośćmi rzuca każde kliknięcie.
      if (name === 'playerRoll') dispatch({ type: 'roll' })
      else if (name === 'stunned') dispatch({ type: 'interact' })
      else if (name === 'explore' && rendererRef.current!.hotspotAt(width / 2, height / 2)) dispatch({ type: 'interact' })
    }
    document.addEventListener('mousemove', onMove)
    document.addEventListener('mousedown', onDown)
    return () => {
      document.removeEventListener('mousemove', onMove)
      document.removeEventListener('mousedown', onDown)
    }
  }, [grabbed, camera, dispatch])

  const hotspotUnder = (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return rendererRef.current?.hotspotAt(
      ((event.clientX - box.left) / box.width) * width,
      ((event.clientY - box.top) / box.height) * height,
    )
  }

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!looking || grabbed) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pressRef.current = { x: event.clientX, y: event.clientY, dragging: false }
  }

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (paused || !looking) pressRef.current = null
    const press = pressRef.current
    if (!press) {
      event.currentTarget.style.cursor = !looking ? 'default' : hotspotUnder(event) ? 'pointer' : 'grab'
      return
    }
    const right = event.clientX - press.x
    const down = event.clientY - press.y
    if (!press.dragging && Math.hypot(right, down) < DRAG_START) return
    event.currentTarget.style.cursor = 'grabbing'
    lookBy(watching ? body : camera, right, down)
    pressRef.current = { x: event.clientX, y: event.clientY, dragging: true }
  }

  const onPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    const press = pressRef.current
    pressRef.current = null
    if (!press || press.dragging || watching) return
    if (state.phase.name === 'explore' && hotspotUnder(event)) dispatch({ type: 'interact' })
    else onGrab()
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        className="scene pixels"
        data-testid="scena"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => (pressRef.current = null)}
        onContextMenu={(event) => event.preventDefault()}
      />
      {grabbed && looking && <div ref={reticleRef} className="reticle" data-testid="celownik" />}
    </>
  )
}

/** Przesunięcie myszy o tyle pikseli obraca głowę. */
function lookBy(camera: Camera, right: number, down: number): void {
  const angle = (QUARTER / (window.innerWidth * MOUSE_QUARTER)) * camera.mouseSpeed
  camera.look(right * angle, down * angle)
}

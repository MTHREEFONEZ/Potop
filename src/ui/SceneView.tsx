import { useEffect, useRef, type PointerEvent } from 'react'
import { currentPlayer } from '../game/reducer.ts'
import type { Dir, GameState } from '../game/types.ts'
import { SceneRenderer } from '../render/scene.ts'

interface Props {
  state: GameState
  width: number
  height: number
  onFace: (dir: Dir) => void
  onInteract: () => void
}

/** Ruch myszy o mniej pikseli to kliknięcie, a nie obracanie. */
const DRAG_START = 6
/** Przesunięcie myszy o tę część szerokości okna obraca o 90 stopni. */
const QUARTER_TURN_SPAN = 0.28

/** Widok pierwszoosobowy: płótno, pętla animacji i obracanie się myszą. */
export function SceneView({ state, width, height, onFace, onInteract }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const rendererRef = useRef<SceneRenderer | null>(null)
  const stateRef = useRef(state)
  const pressRef = useRef<{ x: number; dragging: boolean } | null>(null)

  useEffect(() => {
    stateRef.current = state
  }, [state])

  useEffect(() => {
    const renderer = new SceneRenderer(canvasRef.current!)
    rendererRef.current = renderer
    let frame = requestAnimationFrame(function loop(now) {
      renderer.render(stateRef.current, now)
      frame = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(frame)
  }, [])

  useEffect(() => {
    rendererRef.current?.resize(width, height)
  }, [width, height])

  const exploring = state.phase.name === 'explore'
  const canTurn = exploring || state.phase.name === 'walk'

  const hotspotUnder = (event: PointerEvent<HTMLCanvasElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    return rendererRef.current?.hotspotAt(
      ((event.clientX - box.left) / box.width) * width,
      ((event.clientY - box.top) / box.height) * height,
    )
  }

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!canTurn) return
    event.currentTarget.setPointerCapture(event.pointerId)
    pressRef.current = { x: event.clientX, dragging: false }
  }

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    const press = pressRef.current
    const camera = rendererRef.current!.camera
    if (!press) {
      event.currentTarget.style.cursor = !exploring ? 'default' : hotspotUnder(event) ? 'pointer' : 'ew-resize'
      return
    }
    if (!canTurn) return
    const moved = event.clientX - press.x
    if (!press.dragging) {
      if (Math.abs(moved) < DRAG_START) return
      press.dragging = true
      camera.startDrag()
    }
    const dir = camera.dragTo((moved / (window.innerWidth * QUARTER_TURN_SPAN)) * (Math.PI / 2))
    if (dir !== currentPlayer(state).dir) onFace(dir)
  }

  const onPointerUp = (event: PointerEvent<HTMLCanvasElement>) => {
    const press = pressRef.current
    pressRef.current = null
    if (!press) return
    if (press.dragging) rendererRef.current!.camera.endDrag()
    else if (exploring && hotspotUnder(event)) onInteract()
  }

  return (
    <canvas
      ref={canvasRef}
      className="scene pixels"
      data-testid="scena"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onContextMenu={(event) => event.preventDefault()}
    />
  )
}

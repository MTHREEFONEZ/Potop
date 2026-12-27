import { useState, type CSSProperties } from 'react'
import { turnDir } from './game/dungeon.ts'
import { currentPlayer, isCombat } from './game/reducer.ts'
import { CombatPanel } from './ui/CombatPanel.tsx'
import { canDraw } from './render/gpu.ts'
import { DensityContext, useGame, useKeyboard, useScale } from './ui/hooks.ts'
import { HintBar, Hud } from './ui/Hud.tsx'
import { Banner, DamageNumber, MapWindow, TitleScreen, Unsupported } from './ui/Overlays.tsx'
import { SceneView } from './ui/SceneView.tsx'
import { TileChoice } from './ui/TileChoice.tsx'

/** Czy wciśnięto dany klawisz – według nadrukowanej litery albo jego miejsca na klawiaturze. */
const isKey = (event: KeyboardEvent, letter: string): boolean =>
  event.key.toUpperCase() === letter || event.code === `Key${letter}`

const isConfirm = (event: KeyboardEvent): boolean => event.key === 'Enter' || event.code === 'Space'

export default function App() {
  const [state, dispatch] = useGame()
  const scale = useScale()
  const [focusedCard, setFocusedCard] = useState<{ phaseId: number; index: 0 | 1 }>({ phaseId: -1, index: 0 })
  const [mapOpen, setMapOpen] = useState(false)
  const [supported] = useState(canDraw)
  const { phase, phaseId } = state

  // Podświetlenie karty dotyczy tylko bieżącego wyboru; nowy zaczyna od lewej.
  const focused = focusedCard.phaseId === phaseId ? focusedCard.index : 0
  const focusCard = (index: 0 | 1) => setFocusedCard({ phaseId, index })
  const mapVisible = mapOpen && phase.name === 'explore'

  useKeyboard((event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.code === 'Space' || event.key.startsWith('Arrow')) event.preventDefault()
    if (event.repeat) return

    if (mapVisible) {
      if (isKey(event, 'M') || event.key === 'Escape') setMapOpen(false)
      return
    }

    const left = isKey(event, 'A') || event.key === 'ArrowLeft'
    const right = isKey(event, 'D') || event.key === 'ArrowRight'

    switch (phase.name) {
      case 'title':
        if (isConfirm(event)) dispatch({ type: 'start' })
        break
      case 'explore':
        if (isKey(event, 'W') || event.key === 'ArrowUp') dispatch({ type: 'forward' })
        else if (left || right) dispatch({ type: 'face', dir: turnDir(currentPlayer(state).dir, right ? 1 : -1) })
        else if (isKey(event, 'E')) dispatch({ type: 'interact' })
        else if (isKey(event, 'T')) dispatch({ type: 'endTurn' })
        else if (isKey(event, 'M')) setMapOpen(true)
        break
      case 'walk':
        if (left || right) dispatch({ type: 'face', dir: turnDir(currentPlayer(state).dir, right ? 1 : -1) })
        break
      case 'choose':
        if (event.key === '1' || event.key === '2') dispatch({ type: 'pickTile', index: event.key === '1' ? 0 : 1 })
        else if (left || right) focusCard(right ? 1 : 0)
        else if (isConfirm(event)) dispatch({ type: 'pickTile', index: focused })
        break
      case 'dodge':
        if (isKey(event, phase.key)) dispatch({ type: 'dodgeKey', key: phase.key })
        else if (/^\p{L}$/u.test(event.key)) dispatch({ type: 'dodgeKey', key: event.key.toUpperCase() })
        break
      case 'playerRoll':
        if (isConfirm(event)) dispatch({ type: 'roll' })
        break
      case 'downed':
      case 'rest':
        if (isKey(event, 'T') || isConfirm(event)) dispatch({ type: 'endTurn' })
        break
    }
  })

  if (!supported) return <Unsupported />

  return (
    <DensityContext value={scale.unit / scale.pixel}>
      <main
        className="game"
        data-phase={phase.name}
        style={{ '--px': `${scale.pixel}px`, '--u': `${scale.unit}px`, '--view-w': scale.width, '--view-h': scale.height } as CSSProperties}
      >
        <SceneView
          state={state}
          width={scale.width}
          height={scale.height}
          onFace={(dir) => dispatch({ type: 'face', dir })}
          onInteract={() => dispatch({ type: 'interact' })}
        />
        {phase.name === 'title' ? (
          <TitleScreen onStart={() => dispatch({ type: 'start' })} />
        ) : (
          <Hud state={state} onUseItem={(slot) => dispatch({ type: 'useItem', slot })} onOpenMap={() => setMapOpen(true)} />
        )}
        <HintBar state={state} onEndTurn={() => dispatch({ type: 'endTurn' })} />
        <Banner state={state} />
        <DamageNumber state={state} />
        {isCombat(phase) && <CombatPanel state={state} onRoll={() => dispatch({ type: 'roll' })} />}
        {phase.name === 'choose' && (
          <TileChoice
            options={phase.options}
            focused={focused}
            onFocus={focusCard}
            onPick={(index) => dispatch({ type: 'pickTile', index })}
          />
        )}
        {mapVisible && <MapWindow state={state} onClose={() => setMapOpen(false)} />}
      </main>
    </DensityContext>
  )
}

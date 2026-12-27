import { useCallback } from 'react'
import type { GameState } from '../game/types.ts'
import { C, HEX, PLAYER_LOOKS } from '../render/palette.ts'
import { drawMap, fitMap } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawFrame } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { SprayText } from './SprayText.tsx'

const CONTROLS: readonly (readonly [string, string])[] = [
  ['W', 'idź przed siebie'],
  ['A / D', 'obrót w lewo / w prawo'],
  ['Mysz', 'przytrzymaj i przesuń, żeby się obrócić'],
  ['E', 'podnieś przedmiot, otwórz skrzynię'],
  ['T', 'oddaj turę drugiemu graczowi'],
  ['M', 'mapa lochu'],
]

export function TitleScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="title" onClick={onStart} data-testid="tytul">
      <SprayText text="POTOP" color={HEX.green} size={3} />
      <dl className="controls">
        {CONTROLS.map(([key, what]) => (
          <div key={key}>
            <dt>
              <kbd>{key}</kbd>
            </dt>
            <dd>{what}</dd>
          </div>
        ))}
      </dl>
      <p className="title__start">
        <kbd>Enter</kbd> lub kliknij, żeby wejść do lochu
      </p>
    </div>
  )
}

/** Duży napis na środku ekranu: zmiana tury, wydarzenie, zdobyty punkt. */
export function Banner({ state }: { state: GameState }) {
  const { phase } = state
  const look = PLAYER_LOOKS[state.current]
  let text = ''
  let color: string = HEX.yellow
  if (phase.name === 'turnIntro') {
    text = `TURA GRACZA ${state.current + 1}`
    color = look.hex
  } else if (phase.name === 'event') {
    text = phase.event === 'rat' ? 'SZCZUR!' : 'SKARB!'
    if (phase.event === 'rat') color = HEX.rose
  } else if (phase.name === 'chestOpen') {
    text = '+1 PUNKT!'
  } else if (phase.name === 'ratDead') {
    text = 'ZWYCIĘSTWO!'
    color = HEX.greenLight
  }
  if (!text) return null
  return (
    <div className={phase.name === 'turnIntro' ? 'banner banner--center' : 'banner'} data-testid="baner">
      <SprayText key={state.phaseId} text={text} color={color} size={2} />
    </div>
  )
}

const MAP = { width: 300, height: 186 }
const mapFrame = (b: PixelBuffer) => drawFrame(b, C.green, 90)

/** Cała mapa lochu. Okno ma stały rozmiar, a do niego dopasowuje się skala mapy. */
export function MapWindow({ state, onClose }: { state: GameState; onClose: () => void }) {
  const paint = useCallback(
    (buffer: PixelBuffer, time: number) => drawMap(buffer, state, { ...fitMap(state, MAP.width - 8, MAP.height - 8), time }),
    [state],
  )
  return (
    <div className="shade" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="mapa-tytul" className="window window--map" data-testid="okno-mapy">
        <PixelCanvas width={MAP.width + 12} height={MAP.height + 36} draw={mapFrame} className="window__frame" />
        <header className="window__header">
          <h2 id="mapa-tytul" className="label">
            Mapa lochu
          </h2>
        </header>
        <div className="window__body">
          <PixelCanvas width={MAP.width} height={MAP.height} draw={paint} fps={5} label="Mapa całego odkrytego lochu" />
        </div>
        <footer className="window__footer">
          <span className="hint">
            <kbd>M</kbd> zamknij
          </span>
          <span className="legend">
            <i style={{ background: HEX.rose }} /> szczur
          </span>
          <span className="legend">
            <i style={{ background: HEX.yellow }} /> skrzynia
          </span>
          <span className="legend">
            <i style={{ background: HEX.steel }} /> nieodkryte
          </span>
          <span className="legend">
            <i style={{ background: HEX.greyMid }} /> zawał
          </span>
        </footer>
      </div>
    </div>
  )
}

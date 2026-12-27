import { useCallback } from 'react'
import { INVENTORY_SLOTS, MOVES_PER_TURN, PLAYER_MAX_HP } from '../game/config.ts'
import { passageAt } from '../game/dungeon.ts'
import { currentPlayer, currentTile } from '../game/reducer.ts'
import type { GameState } from '../game/types.ts'
import { C, PLAYER_LOOKS } from '../render/palette.ts'
import { drawMap } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { BOOT_SIZE, drawBoot, drawFrame, drawHeart, drawKeyIcon, drawStar, HEART_SIZE, STAR_SIZE } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { NOTICES } from './text.ts'

const fullHeart = (b: PixelBuffer) => drawHeart(b, true)
const emptyHeart = (b: PixelBuffer) => drawHeart(b, false)
const readyBoot = (b: PixelBuffer) => drawBoot(b, true)
const usedBoot = (b: PixelBuffer) => drawBoot(b, false)
const slotFrame = (b: PixelBuffer) => drawFrame(b, C.greenDark, 12)
const filledSlotFrame = (b: PixelBuffer) => drawFrame(b, C.green, 12)
const mapFrame = (b: PixelBuffer) => drawFrame(b, C.greenDark, 30)

const SLOT = 22
const MAP_CELL = 11
const MAP_SIZE = MAP_CELL * 7

interface Props {
  state: GameState
  onUseItem: (slot: number) => void
  onOpenMap: () => void
}

/** Stałe elementy ekranu: życie, ekwipunek, ruchy, mapa i punkty. */
export function Hud({ state, onUseItem, onOpenMap }: Props) {
  const player = currentPlayer(state)
  const look = PLAYER_LOOKS[state.current]
  const paintMap = useCallback(
    (buffer: PixelBuffer, time: number) => drawMap(buffer, state, { cell: MAP_CELL, center: currentPlayer(state).cell, time }),
    [state],
  )

  return (
    <>
      <section className="hud hud--life" aria-label={`${look.name}, życie: ${player.hp} z ${PLAYER_MAX_HP}`}>
        <h2 className="label" style={{ color: look.hex }} data-testid="aktywny-gracz">
          {look.name}
        </h2>
        <div className="row" data-testid="zycie" data-hp={player.hp}>
          {Array.from({ length: PLAYER_MAX_HP }, (_, i) => (
            <PixelCanvas
              key={i}
              width={HEART_SIZE[0]}
              height={HEART_SIZE[1]}
              draw={i < player.hp ? fullHeart : emptyHeart}
              className={i === player.hp - 1 && player.hp === 1 ? 'pulse' : undefined}
            />
          ))}
        </div>
      </section>

      <section className="hud hud--items" aria-label="Ekwipunek">
        {Array.from({ length: INVENTORY_SLOTS }, (_, slot) => {
          const item = player.items[slot]
          return (
            <button
              key={slot}
              type="button"
              tabIndex={-1}
              className="slot"
              disabled={!item}
              title={item ? 'Klucz – kliknij przy skrzyni skarbów, żeby ją otworzyć' : 'Puste miejsce w ekwipunku'}
              data-testid={`slot-${slot}`}
              data-item={item}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => onUseItem(slot)}
            >
              <PixelCanvas width={SLOT} height={SLOT} draw={item ? filledSlotFrame : slotFrame} />
              {item && <PixelCanvas width={SLOT} height={SLOT} draw={drawKeyIcon} className="slot__item" label="Klucz" />}
            </button>
          )
        })}
      </section>

      <section className="hud hud--moves" aria-label={`Pozostałe ruchy: ${state.movesLeft} z ${MOVES_PER_TURN}`}>
        <span className="label">Ruchy</span>
        <div className="row" data-testid="ruchy" data-moves={state.movesLeft}>
          {Array.from({ length: MOVES_PER_TURN }, (_, i) => (
            <PixelCanvas key={i} width={BOOT_SIZE[0]} height={BOOT_SIZE[1]} draw={i < state.movesLeft ? readyBoot : usedBoot} />
          ))}
        </div>
      </section>

      <section className="hud hud--map">
        <button
          type="button"
          tabIndex={-1}
          className="minimap"
          title="Powiększ mapę (M)"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onOpenMap}
        >
          <PixelCanvas width={MAP_SIZE} height={MAP_SIZE} draw={paintMap} fps={5} label="Mapa okolicy" />
          <PixelCanvas width={MAP_SIZE + 1} height={MAP_SIZE + 1} draw={mapFrame} className="minimap__frame" />
        </button>
        <ul className="scores">
          {state.players.map((other, index) => (
            <li
              key={index}
              style={{ color: PLAYER_LOOKS[index].hex }}
              data-active={index === state.current}
              data-testid={`punkty-${index}`}
              data-points={other.points}
              aria-label={`${PLAYER_LOOKS[index].name}, punkty zwycięstwa: ${other.points}`}
            >
              <span>{PLAYER_LOOKS[index].name}</span>
              <PixelCanvas width={STAR_SIZE[0]} height={STAR_SIZE[1]} draw={drawStar} />
              <span>{other.points}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

function Hint({ keyName, children, strong }: { keyName: string; children: string; strong?: boolean }) {
  return (
    <span className={strong ? 'hint hint--strong' : 'hint'}>
      <kbd>{keyName}</kbd> {children}
    </span>
  )
}

interface HintBarProps {
  state: GameState
  onEndTurn: () => void
}

/** Dolny pasek: co można teraz zrobić. Komunikat nad nim ma zawsze zarezerwowane miejsce. */
export function HintBar({ state, onEndTurn }: HintBarProps) {
  const { phase, notice } = state
  const player = currentPlayer(state)
  const tile = currentTile(state)
  const exploring = phase.name === 'explore'
  const lying = phase.name === 'downed' || phase.name === 'rest'
  if (!exploring && !lying) return null

  const ahead = passageAt(state.tiles, player.cell, player.dir)
  const canPickUp = tile.items.length > 0 && player.items.length < INVENTORY_SLOTS
  const canOpen = tile.chest === 'closed'
  const spent = state.movesLeft === 0

  let message = notice ? NOTICES[notice.code] : ''
  if (phase.name === 'downed') message = 'Padasz na ziemię. Następną turę poświęcisz na odzyskanie 1 punktu życia.'
  if (phase.name === 'rest') message = 'Leżysz i zbierasz siły: odzyskujesz 1 punkt życia. Ta tura przepada.'
  if (!message && spent && !canPickUp) message = 'Koniec ruchów w tej turze.'

  return (
    <footer className="hints" data-testid="podpowiedzi">
      <p className="hints__message" key={notice?.id} role="status">
        {message}
      </p>
      <div className="hints__keys">
        {exploring && !spent && ahead === 'dark' && <Hint keyName="W">wejdź w ciemność</Hint>}
        {exploring && !spent && ahead === 'open' && <Hint keyName="W">idź dalej</Hint>}
        {exploring && <Hint keyName="A / D">lub mysz: obrót</Hint>}
        {exploring && canPickUp && (
          <Hint keyName="E" strong>
            podnieś klucz
          </Hint>
        )}
        {exploring && canOpen && !canPickUp && (
          <Hint keyName="E" strong={player.items.includes('key')}>
            {player.items.includes('key') ? 'otwórz skrzynię kluczem' : 'sprawdź skrzynię'}
          </Hint>
        )}
        <button
          type="button"
          tabIndex={-1}
          className={spent || lying ? 'hint hint--strong hint--button' : 'hint hint--button'}
          data-testid="oddaj-ture"
          onMouseDown={(event) => event.preventDefault()}
          onClick={onEndTurn}
        >
          <kbd>T</kbd> oddaj turę
        </button>
      </div>
    </footer>
  )
}

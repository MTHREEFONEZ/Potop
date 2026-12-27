import { useCallback } from 'react'
import { FEAR_MAX, INVENTORY_SLOTS, MOVES_PER_TURN, PANIC_DAMAGE, PLAYER_MAX_HP } from '../game/config.ts'
import { passageAt } from '../game/dungeon.ts'
import { canRelight, currentPlayer, currentTile } from '../game/reducer.ts'
import type { GameState } from '../game/types.ts'
import { C, PLAYER_LOOKS } from '../render/palette.ts'
import { drawMap } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { Hearts } from './Hearts.tsx'
import { useDensity } from './hooks.ts'
import { BOOT_SIZE, CANDLE_SIZE, drawBoot, drawCandle, drawFear, drawFrame, drawKeyIcon, drawStar, FEAR_SIZE, HEART_SIZE, STAR_SIZE } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { fearText, NOTICES } from './text.ts'

const readyBoot = (b: PixelBuffer, unit: number) => drawBoot(b, unit, true)
const usedBoot = (b: PixelBuffer, unit: number) => drawBoot(b, unit, false)
const burningCandle = (b: PixelBuffer, unit: number, time: number) => drawCandle(b, unit, true, time)
const deadCandle = (b: PixelBuffer, unit: number, time: number) => drawCandle(b, unit, false, time)
const slotFrame = (b: PixelBuffer) => drawFrame(b, C.greenDark, 12)
const filledSlotFrame = (b: PixelBuffer) => drawFrame(b, C.green, 12)
const mapFrame = (b: PixelBuffer) => drawFrame(b, C.greenDark, 30)

const SLOT = 22
/** Bok płytki na małej mapie w jednostkach interfejsu i liczba płytek w rzędzie. */
const MAP_CELL = 11
const MAP_TILES = 7

interface Props {
  state: GameState
  onUseItem: (slot: number) => void
  onOpenMap: () => void
}

/** Stałe elementy ekranu: życie, ekwipunek, ruchy, mapa i punkty. */
export function Hud({ state, onUseItem, onOpenMap }: Props) {
  const player = currentPlayer(state)
  const look = PLAYER_LOOKS[state.current]
  const { fear, candle } = player
  const { phase } = state
  const lost = phase.name === 'ratHit' ? phase.face : phase.name === 'panic' ? PANIC_DAMAGE : 0
  const unit = useDensity()
  // Płytka na mapie ma środek w pikselu, więc jej bok musi być nieparzysty.
  const mapCell = Math.round((MAP_CELL * unit - 1) / 2) * 2 + 1
  const mapSize = (mapCell * MAP_TILES) / unit
  const paintFear = useCallback((buffer: PixelBuffer, scale: number, time: number) => drawFear(buffer, scale, fear, FEAR_MAX, time), [fear])
  const paintMap = useCallback(
    (buffer: PixelBuffer, _: number, time: number) => drawMap(buffer, state, { cell: mapCell, center: currentPlayer(state).cell, time }),
    [state, mapCell],
  )

  return (
    <>
      <section className="hud hud--life" data-hit={lost > 0} aria-label={`${look.name}, życie: ${player.hp} z ${PLAYER_MAX_HP}`}>
        <h2 className="label" style={{ color: look.hex }} data-testid="aktywny-gracz">
          {look.name}
        </h2>
        <div data-testid="zycie" data-hp={player.hp}>
          <Hearts size={HEART_SIZE} hp={player.hp} max={PLAYER_MAX_HP} lost={lost} />
        </div>
        <div className="fear" data-testid="strach" data-fear={fear} title="Strach rośnie w ciemności, a spada w świetle pochodni">
          <span className="label label--fear" data-terror={fear >= FEAR_MAX}>
            Strach
          </span>
          <PixelCanvas
            width={FEAR_SIZE[0]}
            height={FEAR_SIZE[1]}
            draw={paintFear}
            fps={fear >= FEAR_MAX ? 11 : 0}
            label={`Strach: ${fear} z ${FEAR_MAX}, ${fearText(fear)}`}
          />
        </div>
        <div
          className="candle"
          data-testid="swieca"
          data-lit={candle}
          title={candle ? 'Świeca płonie' : 'Świeca zgasła. Zapalisz ją tylko w czerwonym kręgu na starcie'}
        >
          <PixelCanvas
            width={CANDLE_SIZE[0]}
            height={CANDLE_SIZE[1]}
            draw={candle ? burningCandle : deadCandle}
            fps={9}
            label={candle ? 'Świeca płonie' : 'Świeca zgasła'}
          />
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
          <PixelCanvas width={mapSize} height={mapSize} draw={paintMap} fps={5} label="Mapa okolicy" />
          <PixelCanvas width={mapSize + 1} height={mapSize + 1} draw={mapFrame} className="minimap__frame" />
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
  const relight = canRelight(state)
  const spent = state.movesLeft === 0

  let message = notice ? NOTICES[notice.code] : ''
  if (phase.name === 'downed') message = 'Padasz na ziemię. Następną turę poświęcisz na odzyskanie 1 punktu życia.'
  if (phase.name === 'rest') message = 'Leżysz i zbierasz siły: odzyskujesz 1 punkt życia. Ta tura przepada.'
  if (!message && spent && !canPickUp && !relight) message = 'Koniec ruchów w tej turze.'
  if (!message && exploring && !player.candle) {
    message = relight ? 'Stoisz w czerwonym kręgu. Tu zapalisz świecę.' : 'Świeca zgasła. Zapalisz ją tylko w czerwonym kręgu na starcie.'
  }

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
        {exploring && relight && (
          <Hint keyName="E" strong>
            zapal świecę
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

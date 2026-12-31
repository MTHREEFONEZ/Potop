import { useCallback } from 'react'
import {
  CRAWL_STEPS,
  CURSE,
  FEAR_MAX,
  FEAR_PENALTY,
  INVENTORY_SLOTS,
  MOVES_PER_TURN,
  PANIC_MAX,
  PLAYER_MAX_HP,
  SCARE_DAMAGE,
  SPELL_ACCURACY,
  WEAPON_BONUS,
  WEAPON_SLOTS,
} from '../game/config.ts'
import { isBreach, passageAt, portalsAwake } from '../game/dungeon.ts'
import { canCrawl, canRelight, chantSpells, currentPlayer, currentTile, fireNearby, interactionOf, isCombat, isFencing, isGhost, readySpells, weaponBonus } from '../game/reducer.ts'
import type { GameState, ItemKind, Phase } from '../game/types.ts'
import { C, PLAYER_LOOKS } from '../render/palette.ts'
import { drawMap, ZOOM_LEVELS } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { Hearts } from './Hearts.tsx'
import { BOOT, CANDLE_SIZE, CURSE_MARK, drawCandle, drawFear, drawFrame, drawGhostWeapon, drawIcon, drawItemIcon, drawSecondSword, FEAR_SIZE, STAR, USED_BOOT } from './icons.ts'
import { PixelCanvas, type Paint } from './PixelCanvas.tsx'
import { fearText, HERO_TEXT, ITEM_NAMES, NOTICES } from './text.ts'

const readyBoot = drawIcon(BOOT)
const usedBoot = drawIcon(USED_BOOT)
const star = drawIcon(STAR)
const curse = drawIcon(CURSE_MARK)
const burningCandle: Paint = (b, time) => drawCandle(b, true, time)
const deadCandle: Paint = (b, time) => drawCandle(b, false, time)
const slotFrame = (b: PixelBuffer) => drawFrame(b, C.greenDark, 12)
const filledSlotFrame = (b: PixelBuffer) => drawFrame(b, C.green, 12)
const weaponFrame = (b: PixelBuffer) => drawFrame(b, C.brown, 14)
const filledWeaponFrame = (b: PixelBuffer) => drawFrame(b, C.orange, 14)
const mapFrame = (b: PixelBuffer) => drawFrame(b, C.greenDark, 30)

const ITEM_PAINT: Record<ItemKind, Paint> = {
  key: drawItemIcon('key'),
  pain: drawItemIcon('pain'),
  death: drawItemIcon('death'),
  healing: drawItemIcon('healing'),
  daggers: drawItemIcon('daggers'),
  sword: drawItemIcon('sword'),
  axe: drawItemIcon('axe'),
}

const SLOT = 22
/** Bok małej mapy w pikselach gry. */
const MAP_SIZE = 72

/** Walka, zjawa albo napis: środek góry ekranu ma być wolny, a licznik ruchów i tak wtedy nie jest potrzebny. */
function isBusy(phase: Phase): boolean {
  return isCombat(phase) || ['event', 'foeDead', 'chestOpen', 'gust', 'portalIn', 'portalOut', 'prowl', 'scareLeap', 'scareHit', 'scareGone', 'curseStrike', 'curseBite', 'batFlight', 'batLand'].includes(phase.name)
}

/** Gracz właśnie zużywa ruch: but wyskakuje z licznika. */
const isMoving = ({ name }: Phase): boolean => name === 'walk' || name === 'crawl' || name === 'portalIn'

const WEAPON_TITLE = 'Broń nosi się osobno'
/** Dymki rzeczy w plecaku. */
const ITEM_TITLES: Record<ItemKind, string> = {
  key: 'Klucz – kliknij przy skrzyni skarbów, żeby ją otworzyć',
  pain: 'Zaklęcie bólu – dorzuć je po celnym ciosie, gdy potwór jest ogłuszony',
  death: 'Czar śmierci – rani potwora albo, za 1 ruch, nakłada udrękę na innego gracza',
  healing: 'Zwój ozdrowienia – za 1 ruch lecisz jako nietoperz do najbliższego uzdrowienia',
  daggers: WEAPON_TITLE,
  sword: WEAPON_TITLE,
  axe: WEAPON_TITLE,
}

/** Kliknięcie w interfejs nie może odebrać grze klawiatury. */
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

interface Props {
  state: GameState
  /** Czy tura jest cudza: plecak można wtedy tylko oglądać. */
  watching: boolean
  /** Numer powiększenia małej mapy (w ZOOM_LEVELS). */
  zoom: number
  onZoom: (step: 1 | -1) => void
  onUseItem: (slot: number) => void
  onOpenMap: () => void
}

/** Stałe elementy ekranu: życie, broń, plecak, ruchy, mapa i punkty. */
export function Hud({ state, watching, zoom, onZoom, onUseItem, onOpenMap }: Props) {
  const player = currentPlayer(state)
  const look = PLAYER_LOOKS[state.current]
  const { fear, panic, candle, weapons } = player
  const terror = fear >= FEAR_MAX
  const { phase } = state
  const lost = phase.name === 'foeHit' ? phase.face : phase.name === 'scareHit' ? SCARE_DAMAGE : phase.name === 'curseBite' ? CURSE.bite : 0
  const bonus = weaponBonus(player)
  const fencing = isFencing(currentPlayer(state))
  const ghost = isGhost(player)
  // Numer na zwoju to klawisz, którym można go teraz rzucić.
  const castable = watching ? [] : phase.name === 'explore' && state.movesLeft > 0 ? chantSpells(state) : phase.name === 'stunned' ? readySpells(state) : []
  const paintFear = useCallback((buffer: PixelBuffer, time: number) => drawFear(buffer, fear, FEAR_MAX, time), [fear])
  // Powalony Kmicic zamiast ruchów liczy pola, o które może się jeszcze przeczołgać.
  const crawling = player.downed && player.hero === 'kmicic'
  const left = crawling ? player.crawl : state.movesLeft
  const most = crawling ? CRAWL_STEPS : MOVES_PER_TURN
  const candleText = fencing
    ? 'Drugi miecz zajmuje rękę, w której była świeca'
    : candle
      ? 'Świeca płonie'
      : player.hero === 'szamanka'
        ? 'Świeca zgasła. Zapalisz ją czarami klawiszem E'
        : 'Świeca zgasła. Zapalisz ją na starcie, w komnacie z pochodniami albo od świecy drugiego gracza'
  const paintMap = useCallback(
    (buffer: PixelBuffer, time: number) => drawMap(buffer, state, { cell: ZOOM_LEVELS[zoom], center: currentPlayer(state).cell, time }),
    [state, zoom],
  )

  return (
    <>
      <section className="hud hud--life" data-hit={lost > 0} aria-label={`${look.name}, życie: ${player.hp} z ${PLAYER_MAX_HP}`}>
        <h2 className="label" style={{ color: look.hex }} data-testid="aktywny-gracz">
          {look.name} <span className="hero-name">{HERO_TEXT[player.hero].name}</span>
        </h2>
        <div className="vitality" data-testid="zycie" data-hp={player.hp}>
          <Hearts size="large" hp={player.hp} max={PLAYER_MAX_HP} lost={lost} />
          <CurseMark on={player.cursed} />
        </div>
        <div className="fear" data-testid="strach" data-fear={fear} title="Strach rośnie w ciemności, a spada w świetle pochodni">
          <span className="label label--fear" data-terror={terror}>
            Strach{terror && ` −${FEAR_PENALTY}`}
          </span>
          <PixelCanvas
            width={FEAR_SIZE[0]}
            height={FEAR_SIZE[1]}
            draw={paintFear}
            fps={terror ? 11 : 0}
            label={`Strach: ${fear} z ${FEAR_MAX}, ${fearText(fear)}`}
          />
          <span className="label label--panic" data-loaded={panic > 0}>
            Panika
          </span>
          <div
            className="panic"
            data-testid="panika"
            data-panic={panic}
            data-full={panic >= PANIC_MAX}
            role="img"
            aria-label={`Panika: ${panic} z ${PANIC_MAX}`}
            title="Ładuje się przy pełnym strachu. Im pełniejsza, tym mniej czasu na reakcję na zjawy. Światło ją zeruje"
          >
            <div className="panic__fill" style={{ transform: `scaleX(${panic / PANIC_MAX})` }} />
          </div>
        </div>
        <div
          className="candle"
          data-testid="swieca"
          data-lit={candle}
          data-fencing={fencing}
          title={candleText}
        >
          <PixelCanvas
            width={CANDLE_SIZE[0]}
            height={CANDLE_SIZE[1]}
            draw={fencing ? drawSecondSword : candle ? burningCandle : deadCandle}
            fps={fencing ? 0 : 9}
            label={candleText}
          />
        </div>
      </section>

      <section className="hud hud--items" aria-label="Ekwipunek">
        <h3 className="label label--weapons" data-testid="premia" data-bonus={bonus}>
          Broń{bonus > 0 && ` +${bonus}`}
        </h3>
        <div className="slots">
          {Array.from({ length: WEAPON_SLOTS }, (_, slot) => {
            const weapon = weapons[slot]
            return (
              <div
                key={slot}
                className="slot"
                title={weapon ? `${ITEM_NAMES[weapon].name}: +${WEAPON_BONUS[weapon]} do obrażeń` : ghost ? 'Duch nie utrzyma broni' : 'Puste miejsce na broń'}
                data-off={ghost}
                data-testid={`bron-${slot}`}
                data-item={weapon}
              >
                <PixelCanvas width={SLOT} height={SLOT} draw={weapon ? filledWeaponFrame : weaponFrame} />
                <PixelCanvas width={SLOT} height={SLOT} draw={weapon ? ITEM_PAINT[weapon] : drawGhostWeapon} className="slot__item" label={weapon && ITEM_NAMES[weapon].name} />
                {weapon && <span className="slot__bonus">+{WEAPON_BONUS[weapon]}</span>}
              </div>
            )
          })}
        </div>
        <h3 className="label">Plecak</h3>
        <div className="slots">
          {Array.from({ length: INVENTORY_SLOTS }, (_, slot) => {
            const item = player.items[slot]
            const spent = state.spent.includes(slot)
            return (
              <button
                key={slot}
                type="button"
                tabIndex={-1}
                className="slot"
                disabled={!item || watching}
                title={spent ? 'Ten zwój zadziałał już w tej walce' : item ? ITEM_TITLES[item] : 'Puste miejsce w plecaku'}
                data-off={spent}
                data-testid={`slot-${slot}`}
                data-item={item}
                onMouseDown={keepFocus}
                onClick={() => onUseItem(slot)}
              >
                <PixelCanvas width={SLOT} height={SLOT} draw={item ? filledSlotFrame : slotFrame} />
                {item && <PixelCanvas width={SLOT} height={SLOT} draw={ITEM_PAINT[item]} className="slot__item" label={ITEM_NAMES[item].name} />}
                {castable.includes(slot) && <span className="slot__key">{slot + 1}</span>}
              </button>
            )
          })}
        </div>
      </section>

      <section className="hud hud--moves" data-away={isBusy(phase) || (watching && state.current === 0)} aria-label={`${crawling ? 'Pozostałe pola czołgania' : 'Pozostałe ruchy'}: ${left} z ${most}`}>
        <span className="label">{crawling ? 'Czołganie' : 'Ruchy'}</span>
        <div className="row" data-testid="ruchy" data-moves={state.movesLeft} data-crawl={player.crawl}>
          {Array.from({ length: most }, (_, i) => (
            <span key={i} className="boot">
              <PixelCanvas width={BOOT.width} height={BOOT.height} draw={i < left ? readyBoot : usedBoot} />
              {i === left && isMoving(phase) && <PixelCanvas width={BOOT.width} height={BOOT.height} draw={readyBoot} className="boot__spent" />}
            </span>
          ))}
        </div>
      </section>

      <section className="hud hud--map">
        <button type="button" tabIndex={-1} className="minimap" title="Powiększ mapę (M)" onMouseDown={keepFocus} onClick={onOpenMap}>
          <PixelCanvas width={MAP_SIZE} height={MAP_SIZE} draw={paintMap} fps={5} label="Mapa okolicy" />
          <PixelCanvas width={MAP_SIZE} height={MAP_SIZE} draw={mapFrame} className="minimap__frame" />
        </button>
        <div className="zoom" data-testid="zoom" data-zoom={zoom}>
          <button type="button" tabIndex={-1} title="Oddal mapę (−)" disabled={zoom === 0} data-testid="zoom-minus" onMouseDown={keepFocus} onClick={() => onZoom(-1)}>
            −
          </button>
          <button
            type="button"
            tabIndex={-1}
            title="Przybliż mapę (+)"
            disabled={zoom === ZOOM_LEVELS.length - 1}
            data-testid="zoom-plus"
            onMouseDown={keepFocus}
            onClick={() => onZoom(1)}
          >
            +
          </button>
        </div>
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
              <CurseMark on={other.cursed} />
              <PixelCanvas width={STAR.width} height={STAR.height} draw={star} />
              <span>{other.points}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

/** Czaszka przy graczu, którego dręczy klątwa. Bez niej zostaje puste miejsce tej samej wielkości. */
function CurseMark({ on }: { on: boolean }) {
  return (
    <span className="curse" data-on={on} title="Udręka: co turę zabiera życie. Zdejmie ją uzdrowienie">
      <PixelCanvas width={CURSE_MARK.width} height={CURSE_MARK.height} draw={curse} label={on ? 'Udręka' : undefined} />
    </span>
  )
}

function Hint({ keyName, children, strong }: { keyName: string; children: string; strong?: boolean }) {
  return (
    <span className={strong ? 'hint hint--strong' : 'hint'}>
      <kbd>{keyName}</kbd> {children}
    </span>
  )
}

const otherName = (state: GameState): string => PLAYER_LOOKS[1 - state.current].name

/** Co zrobi klawisz E; null, gdy nic. */
function describeInteraction(state: GameState): { text: string; strong: boolean } | null {
  const interaction = interactionOf(state)
  switch (interaction?.name) {
    case 'take':
      return { text: `podnieś ${ITEM_NAMES[interaction.item].take}`, strong: true }
    case 'swap':
      return { text: `zamień broń na ${ITEM_NAMES[interaction.item].take}`, strong: true }
    case 'unlock':
      return { text: 'otwórz skrzynię kluczem', strong: true }
    case 'locked':
      return { text: 'sprawdź skrzynię', strong: false }
    case 'noGrip':
      return { text: 'dotknij broni', strong: false }
    case 'relight':
      return { text: fireNearby(state) === 'player' ? 'zapal od sąsiada' : fireNearby(state) === 'magic' ? 'wyczaruj ogień' : 'zapal świecę', strong: true }
    case 'heal':
      return { text: 'uzdrów się', strong: true }
    default:
      return null
  }
}

interface HintBarProps {
  state: GameState
  /** Czy mysz obraca głowę bez trzymania przycisku. */
  grabbed: boolean
  onEndTurn: () => void
}

/** Dolny pasek: co można teraz zrobić. Komunikat nad nim ma zawsze zarezerwowane miejsce. */
export function HintBar({ state, grabbed, onEndTurn }: HintBarProps) {
  const { phase, notice } = state
  const player = currentPlayer(state)
  const exploring = phase.name === 'explore'
  const lying = phase.name === 'downed' || phase.name === 'rest'
  const crawling = canCrawl(state)

  if (phase.name === 'scareWarning') {
    return (
      <footer className="hints" data-testid="podpowiedzi">
        <p className="hints__message">Coś się skrada! Spójrz na wykrzyknik, zanim zaatakuje.</p>
        <div className="hints__keys">
          <Hint keyName="A / D" strong>
            przytrzymaj, żeby się obrócić
          </Hint>
          {grabbed && (
            <Hint keyName="Mysz" strong>
              rozejrzyj się
            </Hint>
          )}
        </div>
      </footer>
    )
  }
  if (phase.name === 'ritual') {
    const { score, lifted } = phase
    return (
      <footer className="hints" data-testid="podpowiedzi">
        <p className="hints__message">
          {score === null
            ? 'Narysuj znak jednym ruchem, od S do K. Zaklęcie kosztuje 1 ruch.'
            : lifted
              ? 'Ręka oderwana przed końcem! Zacznij od nowa od S.'
              : `Za mało: ${Math.floor(score * 100)}% z ${SPELL_ACCURACY * 100}%. Spróbuj jeszcze raz.`}
        </p>
        <div className="hints__keys">
          <Hint keyName="Mysz" strong>
            przytrzymaj i rysuj
          </Hint>
          <Hint keyName="Esc">zwiń pergamin</Hint>
        </div>
      </footer>
    )
  }
  if (!exploring && !lying) return null

  const ahead = passageAt(state.tiles, player.cell, player.dir)
  const facingPortal = exploring && currentTile(state).portal === player.dir
  const breach = exploring && isGhost(player) && isBreach(state.tiles, player.cell, player.dir)
  const awake = portalsAwake(state.tiles)
  const action = exploring ? describeInteraction(state) : null
  const spent = state.movesLeft === 0
  const chants = chantSpells(state)

  let message = notice ? NOTICES[notice.code] : ''
  if (!message && crawling) message = `Doczołgaj się do źródła albo na start, a wstaniesz zdrowy. Zostało sił na pola: ${player.crawl}.`
  if (!message && phase.name === 'downed') message = 'Padasz na ziemię. Następną turę poświęcisz na odzyskanie 1 punktu życia.'
  if (!message && phase.name === 'rest') message = 'Leżysz i odzyskujesz 1 punkt życia. Wstaniesz w swojej następnej turze.'
  if (!message && spent && !action?.strong) message = 'Koniec ruchów w tej turze.'
  if (!message && facingPortal && !awake) message = NOTICES.portalAsleep
  if (!message && exploring && !player.candle && !isFencing(player)) {
    const fire = fireNearby(state)
    message = !canRelight(state)
      ? 'Świeca zgasła. Zapalisz ją na starcie, od pochodni w komnacie albo od świecy drugiego gracza.'
      : fire === 'player'
        ? `${otherName(state)} stoi obok z płonącą świecą. Możesz odpalić od niej swoją.`
        : fire === 'magic'
          ? 'Świeca zgasła, ale twoje czary zapalą ją wszędzie.'
          : 'Jest tu ogień. Możesz zapalić świecę.'
  }

  return (
    <footer className="hints" data-testid="podpowiedzi">
      <p className="hints__message" key={notice?.id} role="status">
        {message}
      </p>
      <div className="hints__keys">
        {exploring && <Hint keyName="W / S">{!spent && ahead === 'dark' ? 'idź w ciemność' : 'idź'}</Hint>}
        {crawling && ahead === 'open' && (
          <Hint keyName="W" strong>
            czołgaj się
          </Hint>
        )}
        {breach && !spent && (
          <Hint keyName="W" strong>
            przeniknij przez mur
          </Hint>
        )}
        {facingPortal && !spent && awake && (
          <Hint keyName="W" strong>
            wejdź w teleport
          </Hint>
        )}
        {(exploring || crawling) && <Hint keyName="A / D">obrót</Hint>}
        {(exploring || crawling) && !grabbed && <Hint keyName="Klik">mysz</Hint>}
        {action && (
          <Hint keyName="E" strong={action.strong}>
            {action.text}
          </Hint>
        )}
        {exploring && player.hero === 'szamanka' && !state.glow && <Hint keyName="F">światło</Hint>}
        {exploring && !spent && chants.length > 0 && <Hint keyName={chants.map((slot) => slot + 1).join(' / ')}>zaklęcie</Hint>}
        <button
          type="button"
          tabIndex={-1}
          className={spent || (lying && !crawling) ? 'hint hint--strong hint--button' : 'hint hint--button'}
          data-testid="oddaj-ture"
          onMouseDown={keepFocus}
          onClick={onEndTurn}
        >
          <kbd>T</kbd> oddaj turę
        </button>
      </div>
    </footer>
  )
}

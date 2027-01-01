import { useCallback, type ReactNode } from 'react'
import {
  BEAST_KILLS,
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
import { canCrawl, canRelight, chantSpells, currentPlayer, currentTile, fireNearby, interactionOf, isCombat, idleSlots, isFencing, isGhost, isHungry, readySpells, weaponBonus } from '../game/reducer.ts'
import type { GameState, ItemKind, Phase } from '../game/types.ts'
import { C, PLAYER_LOOKS } from '../render/palette.ts'
import { drawMap, ZOOM_LEVELS } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { Hearts } from './Hearts.tsx'
import { BOOT, CANDLE_SIZE, CURSE_MARK, drawBeastEye, drawCandle, drawFear, drawFrame, drawGhostWeapon, drawHole, drawIcon, drawItemIcon, drawSecondSword, FEAR_SIZE, STAR, USED_BOOT } from './icons.ts'
import { PixelCanvas, type Paint } from './PixelCanvas.tsx'
import { fearText, HERO_TEXT, ITEM_NAMES, itemUse, NOTICES, pointsText } from './text.ts'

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
const MAP_SIZE = 50

/** Walka, zjawa albo napis: środek góry ekranu ma być wolny, a licznik ruchów i tak wtedy nie jest potrzebny. */
function isBusy(phase: Phase): boolean {
  return isCombat(phase) || ['event', 'foeDead', 'trophy', 'chestOpen', 'gust', 'portalIn', 'portalOut', 'prowl', 'scareLeap', 'scareHit', 'scareGone', 'curseStrike', 'curseBite', 'batFlight', 'batLand', 'morph', 'hunt', 'pounce', 'maul', 'loot'].includes(phase.name)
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

/** Klawisz przy rzeczy, której dotyczy: żółty, gdy można go teraz użyć, a szary, gdy nie. */
function Key({ name, on = true }: { name: string; on?: boolean }) {
  return (
    <kbd className="key" data-on={on}>
      {name}
    </kbd>
  )
}

interface Props {
  state: GameState
  /** Czy tura jest cudza: plecak można wtedy tylko oglądać. */
  watching: boolean
  /** Numer powiększenia małej mapy (w ZOOM_LEVELS). */
  zoom: number
  /** Czy karta z opisami jest rozwinięta. */
  help: boolean
  onHelp: () => void
  onUseItem: (slot: number) => void
  onOpenMap: () => void
  onEndTurn: () => void
}

/**
 * Stałe elementy ekranu, po jednym w każdym rogu: życie, plecak z bronią, ruchy i mapa.
 * Klawisz H rozwija z lewej kartę z nazwami i opisami; życie zostaje wtedy na swoim miejscu.
 */
export function Hud({ state, watching, zoom, help, onHelp, onUseItem, onOpenMap, onEndTurn }: Props) {
  const player = currentPlayer(state)
  const look = PLAYER_LOOKS[state.current]
  const { fear, panic, candle, weapons } = player
  const terror = fear >= FEAR_MAX
  const { phase } = state
  const lost = phase.name === 'foeHit' ? phase.face : phase.name === 'scareHit' ? SCARE_DAMAGE : phase.name === 'curseBite' ? CURSE.bite : 0
  const bonus = weaponBonus(player)
  const idle = idleSlots(player)
  const holes = Array.from({ length: WEAPON_SLOTS }, (_, slot) => idle.includes(slot))
  const fencing = isFencing(player)
  const ghost = isGhost(player)
  const exploring = !watching && phase.name === 'explore'
  // Panel walki zajmuje środek dołu, więc plecak i broń stają wtedy po jego bokach.
  const fighting = !watching && (isCombat(phase) || phase.name === 'hunt')
  const hunter = player.hero === 'lowca'
  const { beast, kills, hangover } = player
  const wakes = !watching && (exploring || phase.name === 'playerRoll') && isHungry(state)
  // Zwoje, które można teraz rzucić klawiszem z ich numerem.
  const castable = watching ? [] : exploring && state.movesLeft > 0 ? chantSpells(state) : phase.name === 'stunned' && !phase.spell ? readySpells(state) : []
  const unlocking = exploring && interactionOf(state)?.name === 'unlock'
  const paintFear = useCallback((buffer: PixelBuffer, time: number) => drawFear(buffer, fear, FEAR_MAX, time), [fear])
  // Powalony Kmicic zamiast ruchów liczy pola, o które może się jeszcze przeczołgać.
  const crawling = player.downed && player.hero === 'kmicic'
  const left = crawling ? player.crawl : state.movesLeft
  const most = crawling ? CRAWL_STEPS : MOVES_PER_TURN
  const lying = phase.name === 'downed' || phase.name === 'rest'
  const canEnd = !watching && (exploring || lying)
  const mustEnd = canEnd && (lying ? !canCrawl(state) : state.movesLeft === 0)
  const candleText = beast
    ? 'Bestia widzi w ciemności'
    : fencing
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

  const weaponSlots = Array.from({ length: WEAPON_SLOTS }, (_, slot) => {
    const weapon = weapons[slot]
    return (
      <div
        key={slot}
        className={help ? 'entry' : 'slot'}
        title={holes[slot] ? 'Przebita dłoń niczego nie utrzyma. Zagoi ją uzdrowienie' : weapon ? `${ITEM_NAMES[weapon].name}: +${WEAPON_BONUS[weapon]} do obrażeń` : ghost ? 'Duch nie utrzyma broni' : 'Puste miejsce na broń'}
        data-off={ghost}
        data-pierced={holes[slot]}
        data-empty={!weapon}
        data-testid={`bron-${slot}`}
        data-item={weapon}
      >
        {!help && <PixelCanvas width={SLOT} height={SLOT} draw={weapon ? filledWeaponFrame : weaponFrame} />}
        <span className="slot__item">
          <PixelCanvas width={SLOT} height={SLOT} draw={weapon ? ITEM_PAINT[weapon] : drawGhostWeapon} label={weapon && ITEM_NAMES[weapon].name} />
        </span>
        {holes[slot] && (
          <span className="slot__item slot__hole">
            <PixelCanvas width={SLOT} height={SLOT} draw={drawHole} label="Przebita dłoń" />
          </span>
        )}
        {help ? (
          <Description name={weapon ? ITEM_NAMES[weapon].name : 'Bez broni'} use={holes[slot] ? 'przebita dłoń: −1 do rzutu' : weapon ? `+${WEAPON_BONUS[weapon]} do ciosu` : ghost ? 'duch jej nie utrzyma' : 'wolne miejsce'} />
        ) : (
          weapon && !holes[slot] && <span className="slot__bonus">+{WEAPON_BONUS[weapon]}</span>
        )}
      </div>
    )
  })

  const itemSlots = Array.from({ length: INVENTORY_SLOTS }, (_, slot) => {
    const item = player.items[slot]
    const spent = state.spent.includes(slot)
    return (
      <button
        key={slot}
        type="button"
        tabIndex={-1}
        className={help ? 'entry' : 'slot'}
        disabled={!item || watching}
        title={spent ? 'Ten zwój zadziałał już w tej walce' : item ? ITEM_TITLES[item] : 'Puste miejsce w plecaku'}
        data-off={spent}
        data-empty={!item}
        data-testid={`slot-${slot}`}
        data-item={item}
        onMouseDown={keepFocus}
        onClick={() => onUseItem(slot)}
      >
        {!help && <PixelCanvas width={SLOT} height={SLOT} draw={item ? filledSlotFrame : slotFrame} />}
        <span className="slot__item">{item && <PixelCanvas width={SLOT} height={SLOT} draw={ITEM_PAINT[item]} label={ITEM_NAMES[item].name} />}</span>
        {help && <Description name={item ? ITEM_NAMES[item].name : 'Puste miejsce'} use={!item ? '' : spent ? 'już rzucone' : itemUse(item, isCombat(phase))} />}
        {item && <Key name={item === 'key' ? 'E' : String(slot + 1)} on={item === 'key' ? unlocking : castable.includes(slot)} />}
      </button>
    )
  })

  return (
    <>
      {help && <div className="help-card" data-testid="karta" />}
      <section className="hud hud--life" data-hit={lost > 0} data-help={help} aria-label={`${look.name}, życie: ${player.hp} z ${PLAYER_MAX_HP}`}>
        <h2 className="label" style={{ color: look.hex }} data-testid="aktywny-gracz" hidden={!help && !watching}>
          {look.name} <span className="hero-name">{HERO_TEXT[player.hero].name}</span>
        </h2>
        <div className="vitality" data-testid="zycie" data-hp={player.hp}>
          <Hearts size="large" hp={player.hp} max={PLAYER_MAX_HP} lost={lost} />
          <CurseMark on={player.cursed} />
        </div>
        <div className="fear" data-testid="strach" data-fear={fear} title="Strach rośnie w ciemności, a spada w świetle pochodni">
          {help && (
            <span className="label label--fear" data-terror={terror}>
              Strach{terror && ` −${FEAR_PENALTY} do ciosu`}
            </span>
          )}
          <PixelCanvas
            width={FEAR_SIZE[0]}
            height={FEAR_SIZE[1]}
            draw={paintFear}
            fps={terror ? 11 : 0}
            label={`Strach: ${fear} z ${FEAR_MAX}, ${fearText(fear)}`}
          />
          {help && (
            <span className="label label--panic" data-loaded={panic > 0}>
              Panika
            </span>
          )}
          <div
            className="panic"
            data-testid="panika"
            data-panic={panic}
            data-full={panic >= PANIC_MAX}
            hidden={!help && panic === 0}
            role="img"
            aria-label={`Panika: ${panic} z ${PANIC_MAX}`}
            title="Ładuje się przy pełnym strachu. Im pełniejsza, tym mniej czasu na reakcję na zjawy. Światło ją zeruje"
          >
            <div className="panic__fill" style={{ transform: `scaleX(${panic / PANIC_MAX})` }} />
          </div>
        </div>
        <div className="candle" data-testid="swieca" data-lit={candle} data-fencing={fencing} title={candleText}>
          <PixelCanvas
            width={CANDLE_SIZE[0]}
            height={CANDLE_SIZE[1]}
            draw={beast ? drawBeastEye : fencing ? drawSecondSword : candle ? burningCandle : deadCandle}
            fps={fencing ? 0 : 9}
            label={candleText}
          />
          {player.hero === 'szamanka' && !help && <Key name="F" on={exploring && !state.glow} />}
          {hunter && !help && <Key name="F" on={wakes || (exploring && beast)} />}
          {hunter && (
            <span className="hunger" data-testid="glod" data-kills={kills} data-sick={hangover > 0} role="img" aria-label={`${hangover > 0 ? 'Kac bestii. ' : ''}Pokonani przeciwnicy: ${Math.min(kills, BEAST_KILLS)} z ${BEAST_KILLS}`} title={hangover > 0 ? 'Kac bestii: w tej turze się nie zmienisz' : `${BEAST_KILLS} pokonanych przeciwników budzi bestię. Budzi ją też gracz z 1 życiem`}>
              {Array.from({ length: BEAST_KILLS }, (_, i) => (
                <i key={i} data-full={i < kills} />
              ))}
            </span>
          )}
        </div>
      </section>

      <section className="hud hud--items" data-help={help} data-fight={fighting} aria-label="Ekwipunek">
        <div className="slots slots--weapons" data-testid="premia" data-bonus={bonus}>
          {weaponSlots}
        </div>
        <div className="slots slots--pack">{itemSlots}</div>
      </section>

      <section className="hud hud--turn" data-fight={fighting}>
        <div className="moves" data-away={isBusy(phase) || (watching && state.current === 0)} aria-label={`${crawling ? 'Pozostałe pola czołgania' : 'Pozostałe ruchy'}: ${left} z ${most}`}>
          <div className="row" data-testid="ruchy" data-moves={state.movesLeft} data-crawl={player.crawl}>
            {Array.from({ length: most }, (_, i) => (
              <span key={i} className="boot">
                <PixelCanvas width={BOOT.width} height={BOOT.height} draw={i < left ? readyBoot : usedBoot} />
                {i === left && isMoving(phase) && <PixelCanvas width={BOOT.width} height={BOOT.height} draw={readyBoot} className="boot__spent" />}
              </span>
            ))}
          </div>
          {!watching && (
            <button type="button" tabIndex={-1} className="action" data-strong={mustEnd} disabled={!canEnd} data-testid="oddaj-ture" onMouseDown={keepFocus} onClick={onEndTurn}>
              <Key name="T" on={canEnd} /> koniec tury
            </button>
          )}
        </div>
        <button type="button" tabIndex={-1} className="action action--help" data-testid="pomoc" aria-expanded={help} onMouseDown={keepFocus} onClick={onHelp}>
          <Key name="H" /> {help ? 'zwiń' : 'opisy'}
        </button>
      </section>

      {help && !fighting && !watching && (
        <dl className="hud hud--controls" data-testid="sterowanie">
          <Control name="W / S">idź</Control>
          <Control name="A / D">obrót</Control>
          <Control name="Mysz">patrz</Control>
          {player.hero === 'szamanka' && <Control name="F">światło</Control>}
          {hunter && <Control name="F">{beast ? 'łowy' : 'bestia'}</Control>}
          <Control name="M">mapa</Control>
          <Control name="+ / −">skala mapy</Control>
          <Control name="Esc">pauza</Control>
        </dl>
      )}

      <section className="hud hud--map">
        <button type="button" tabIndex={-1} className="minimap" title="Powiększ mapę (M)" data-testid="mapka" data-zoom={zoom} onMouseDown={keepFocus} onClick={onOpenMap}>
          <PixelCanvas width={MAP_SIZE} height={MAP_SIZE} draw={paintMap} fps={5} label="Mapa okolicy" />
          <PixelCanvas width={MAP_SIZE} height={MAP_SIZE} draw={mapFrame} className="minimap__frame" />
        </button>
        <ul className="scores">
          {state.players.map((other, index) => (
            <li
              key={index}
              style={{ color: PLAYER_LOOKS[index].hex }}
              data-active={index === state.current}
              data-testid={`punkty-${index}`}
              data-points={other.points}
              aria-label={`${PLAYER_LOOKS[index].name}, punkty zwycięstwa: ${pointsText(other.points)}`}
            >
              <span>{PLAYER_LOOKS[index].name}</span>
              <CurseMark on={other.cursed} />
              <PixelCanvas width={STAR.width} height={STAR.height} draw={star} />
              <span>{pointsText(other.points)}</span>
            </li>
          ))}
        </ul>
      </section>
    </>
  )
}

/** Wiersz karty: nazwa rzeczy, a pod nią, do czego służy. */
function Description({ name, use }: { name: string; use: string }) {
  return (
    <span className="entry__text">
      {name}
      <small>{use}</small>
    </span>
  )
}

function Control({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div>
      <dt>
        <Key name={name} />
      </dt>
      <dd>{children}</dd>
    </div>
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
}

/** Komunikat na dole i, tuż pod środkiem ekranu, tylko te klawisze, które dotyczą rzeczy przed graczem. */
export function HintBar({ state, grabbed }: HintBarProps) {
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
  const hungry = exploring && isHungry(state)
  const beast = exploring && player.beast

  let message = notice ? NOTICES[notice.code] : ''
  if (!message && crawling) message = `Doczołgaj się do źródła albo na start, a wstaniesz zdrowy. Zostało sił na pola: ${player.crawl}.`
  if (!message && phase.name === 'downed') message = 'Padasz na ziemię. Następną turę poświęcisz na odzyskanie 1 punktu życia.'
  if (!message && phase.name === 'rest') message = 'Leżysz i odzyskujesz 1 punkt życia. Wstaniesz w swojej następnej turze.'
  if (!message && spent && !action?.strong) message = 'Koniec ruchów w tej turze.'
  if (!message && facingPortal && !awake) message = NOTICES.portalAsleep
  if (!message && hungry) message = 'Czujesz krew. Bestia chce się wydostać.'
  if (!message && exploring && player.hangover > 0 && (player.hangover === 1 || player.kills >= BEAST_KILLS)) message = 'Kac bestii: w tej turze się nie zmienisz.'
  if (!message && beast) message = 'Pasy krwi prowadzą do ofiar. Wybierz, za kim pobiegniesz.'
  if (!message && exploring && !player.candle && !beast && !isFencing(player)) {
    const fire = fireNearby(state)
    message = !canRelight(state)
      ? 'Świeca zgasła. Zapalisz ją na starcie, od pochodni w komnacie albo od świecy drugiego gracza.'
      : fire === 'player'
        ? `${otherName(state)} stoi obok z płonącą świecą. Możesz odpalić od niej swoją.`
        : fire === 'magic'
          ? 'Świeca zgasła, ale twoje czary zapalą ją wszędzie.'
          : 'Jest tu ogień. Możesz zapalić świecę.'
  }

  const step = facingPortal && !spent && awake ? 'wejdź w teleport' : breach && !spent ? 'przeniknij przez mur' : crawling && ahead === 'open' ? 'czołgaj się' : null

  return (
    <>
      <div className="prompt" data-testid="podpowiedzi">
        {step && (
          <Hint keyName="W" strong>
            {step}
          </Hint>
        )}
        {action && (
          <Hint keyName="E" strong={action.strong}>
            {action.text}
          </Hint>
        )}
        {(hungry || (beast && !spent)) && (
          <Hint keyName="F" strong>
            {beast ? 'zacznij łowy' : 'zmień się w bestię'}
          </Hint>
        )}
      </div>
      <footer className="hints">
        <p className="hints__message" key={notice?.id} role="status">
          {message}
        </p>
      </footer>
    </>
  )
}

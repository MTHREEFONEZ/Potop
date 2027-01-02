import { useCallback, type ReactNode } from 'react'
import { BEAST_DIE, DODGE_KEYS, MONSTERS, SPELL_ACCURACY, SHOT_DAMAGE, SPELL_TIME_BONUS, SPELLS } from '../game/config.ts'
import { currentPlayer, blowOf, currentTile, damageOf, extraDieOf, fearPenalty, isFencing, isGhost, isHungry, isHelpless, isScare, nailOf, POOL_SLOT, readySpells, spellAt, weaponBonus, wieldedBy } from '../game/reducer.ts'
import type { GameState, MonsterKind, SpellKind } from '../game/types.ts'
import { C, type Color } from '../render/palette.ts'
import { hash2, type PixelBuffer } from '../render/spray.ts'
import { Hearts } from './Hearts.tsx'
import { drawDie, drawFrame, drawItemIcon, drawKeycap, drawPistol, drawSmallDie, SMALL_DIE, type DieOwner } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { BEAST_STRIKE, damageText, GHOST_STRIKE, ITEM_NAMES, MONSTER_TEXT, spellEffect, STRIKE_NAMES } from './text.ts'

const DIE = 34
const KEY = 26
const panelFrame = (b: PixelBuffer) => drawFrame(b, C.rose, 80)

type Tone = 'plain' | 'good' | 'bad'

/** Klawisz w rzędzie: niepotrzebny, do wciśnięcia, trzymany albo spóźniony. */
type KeyState = 'idle' | 'wanted' | 'held' | 'failed'

interface View {
  /** Lewe pole o stałym rozmiarze z kostką; uniki mają zamiast niego rząd klawiszy. */
  symbol?: ReactNode
  keys?: (key: string) => KeyState
  title: string
  detail: ReactNode
  tone: Tone
}

const CHORD_TEXT = ['Wciśnij klawisz!', 'Wciśnij dwa naraz!', 'Wciśnij trzy naraz!'] as const

/** Sekwencja uników: przed potworem i przed zjawą wygląda tak samo, zmienia się tylko stawka. */
function describeDodge(phase: Extract<GameState['phase'], { name: 'dodge' | 'dodgeResult' }>): View {
  const { by, keys, attack, total, rapid } = phase
  if (phase.name === 'dodge') {
    return {
      keys: (key) => (phase.held.includes(key) ? 'held' : keys.includes(key) ? 'wanted' : 'idle'),
      title: rapid ? `Szybko! ${attack} z ${total}` : `Unik ${attack} z ${total}`,
      detail: rapid ? 'Stawką jest drugi strzał!' : CHORD_TEXT[keys.length - 1],
      tone: 'plain',
    }
  }
  const { outcome } = phase
  const foe = isScare(by) ? null : MONSTER_TEXT[by]
  if (outcome !== 'dodged') {
    return {
      keys: (key) => (keys.includes(key) ? 'failed' : 'idle'),
      title: outcome === 'tooSlow' ? 'Za wolno!' : 'Zły klawisz!',
      detail: rapid ? 'Drugi strzał przepada, ale atak nadal jest twój.' : foe ? `Pierwszy cios należy do ${foe.of}.` : 'Zjawa cię dosięga.',
      tone: 'bad',
    }
  }
  const last = attack === total
  return {
    keys: (key) => (keys.includes(key) ? 'held' : 'idle'),
    title: rapid ? (last ? 'Przeładowane!' : 'Dobrze!') : last ? 'Uniki udane!' : 'Unik!',
    detail: rapid ? (last ? 'Drugi strzał gotowy.' : 'Dalej, dalej!') : !last ? 'Kolejny atak już leci…' : foe ? 'To ty zaczynasz walkę.' : 'Zjawa trafia w pustkę i znika.',
    tone: 'good',
  }
}

/** Klawisz razem z opisem, który można też kliknąć. */
function Choice({ name, text, id, onPick }: { name: string; text: string; id: string; onPick: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      className="combat__choice"
      data-testid={id}
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => {
        // Kliknięcie samego panelu to zwykły rzut albo cios.
        event.stopPropagation()
        onPick()
      }}
    >
      <kbd>{name}</kbd> {text}
    </button>
  )
}

function describe(state: GameState, kind: MonsterKind, aimed: number, { onNail, onBeast }: Pick<Props, 'onNail' | 'onBeast'>): View {
  const { phase } = state
  const foe = MONSTER_TEXT[kind]
  const player = currentPlayer(state)
  const bonus = weaponBonus(player)
  const fencing = isFencing(player)
  const ghost = isGhost(player)
  const held = wieldedBy(player)
  const paired = extraDieOf(player) !== null
  // Pełny strach osłabia każdy rzut.
  const penalty = fearPenalty(player)
  const extras = [bonus > 0 && `+${bonus} z broni`, penalty > 0 && `−${penalty} ze strachu`, player.wounds > 0 && `−${player.wounds} z ran dłoni`].filter(Boolean).join(', ')
  const promise = extras ? `Do wyniku: ${extras}.` : 'Ile wypadnie, tyle zadasz obrażeń.'
  switch (phase.name) {
    case 'trip':
      return { symbol: <Die owner={kind} face={MONSTERS[kind].die.findLast((face) => face > 0)!} />, title: 'Krasnal depcze własną brodę!', detail: `Z uników nici. Pierwszy cios należy do ${foe.of}.`, tone: 'bad' }
    case 'event':
      if (player.hero === 'krasnal') return { symbol: <Die owner={kind} face={MONSTERS[kind].die.findLast((face) => face > 0)!} />, title: foe[phase.meeting], detail: 'Nogi, broda, księga… wszystko się plącze.', tone: 'bad' }
      return {
        keys: () => 'idle',
        title: foe[phase.meeting],
        detail: 'Palce na klawisze!',
        tone: 'bad',
      }
    case 'playerRoll':
      return {
        symbol: <Die owner="player" face={6} />,
        title: isHelpless(state) ? 'Cudze ręce, twój atak' : 'Twój atak',
        detail: isHelpless(state) ? (
          <>
            <kbd>Spacja</kbd> machnij
            <br />W cudzym ciele zawsze pudłujesz.
          </>
        ) : (
          <>
            <kbd>Spacja</kbd> rzuć {paired ? 'kośćmi' : 'kością'}
            {isHungry(state) ? (
              <>
                <br />
                <Choice name="F" text="zmień się w bestię" id="walka-bestia" onPick={onBeast} />
              </>
            ) : (
              extras && ` (${extras})`
            )}
          </>
        ),
        tone: 'plain',
      }
    case 'playerRolling':
      return { symbol: <Die owner="player" face={phase.face} rolling />, title: paired ? 'Rzucasz kośćmi…' : 'Rzucasz kością…', detail: promise, tone: 'plain' }
    case 'fate': {
      const nail = nailOf(state)
      return {
        symbol: <Die owner="player" face={phase.face} />,
        title: `Wypadło ${phase.face}: zadasz ${damageOf(player, { face: phase.face, extra: null })}`,
        detail: (
          <>
            <kbd>Spacja</kbd> uderz
            <br />
            {nail && <Choice name="E" text={nail.through ? 'przebij dłoń i rzuć znów' : 'gwóźdź: rzuć znów'} id="walka-gwozdz" onPick={onNail} />}
          </>
        ),
        tone: 'plain',
      }
    }
    case 'nail':
      return {
        symbol: <Die owner="player" face={phase.face} rewinding />,
        title: 'Czas się cofa…',
        detail: phase.through ? 'Dłoń przebita na wylot: −1 do rzutów i jedna broń mniej.' : 'Gwóźdź wchodzi płytko. Następny w tej walce przebije dłoń.',
        tone: phase.through ? 'bad' : 'plain',
      }
    case 'morph':
      return { symbol: <Die owner="bestia" face={3} />, title: 'Budzi się bestia!', detail: 'Od teraz dorzucasz drugą kostkę: ✕ ✕ 2 2 3 3.', tone: 'good' }
    case 'playerStrike':
      return { symbol: <Die owner="player" face={phase.face} />, title: fencing ? 'Tniesz dwoma mieczami!' : player.beast ? BEAST_STRIKE : held === 'claws' ? GHOST_STRIKE : STRIKE_NAMES[held], detail: promise, tone: 'plain' }
    case 'playerHit': {
      const { face, extra } = phase
      const damage = blowOf(state, phase)
      if (isHelpless(state)) return { symbol: <Die owner="player" face={phase.face} />, title: 'Pudło: cudze ręce!', detail: `Opętane ciało trafia tylko w powietrze. Teraz kolej ${foe.of}.`, tone: 'bad' }
      const dice = extra === null ? `Kostka ${face}` : `Kostki ${face} + ${extra || 'pudło'}`
      const stunned = damage > 0 && readySpells(state).length > 0
      const sum = extras ? `${dice}${penalty > 0 ? ` − strach ${penalty}` : ''}${player.wounds > 0 ? ` − rany ${player.wounds}` : ''}${bonus > 0 ? ` + broń ${bonus}` : ''}. ` : ''
      return {
        symbol: <Die owner="player" face={phase.face} />,
        title: damage > 0 ? `Zadajesz ${damageText(damage)}!` : penalty > 0 ? 'Pudło ze strachu!' : 'Pudło: dłonie zawodzą!',
        detail: sum + (currentTile(state).monster?.hp === 0 ? foe.dead : stunned ? 'Cios ogłusza potwora!' : `Teraz kolej ${foe.of}.`),
        tone: damage > 0 ? 'good' : 'bad',
      }
    }
    case 'stunned': {
      const spell = phase.spell ?? spellAt(state, aimed) ?? 'pain'
      const echoed = aimed >= POOL_SLOT
      const symbol = <SpellIcon spell={spell} />
      if (phase.spell && phase.lifted) {
        return { symbol, title: 'Ręka oderwana!', detail: 'Rysuj bez przerwy aż do K. Zacznij od nowa od S!', tone: 'bad' }
      }
      if (phase.spell && phase.score !== null) {
        return { symbol, title: `Za mało: ${Math.floor(phase.score * 100)}%`, detail: `Znak musi się zgadzać w ${SPELL_ACCURACY * 100}%. Spróbuj jeszcze raz!`, tone: 'bad' }
      }
      if (phase.spell) return { symbol, title: 'Narysuj znak!', detail: 'Jednym ruchem od S do K, nie puszczając przycisku myszy.', tone: 'plain' }
      return {
        symbol,
        title: 'Potwór jest ogłuszony!',
        detail: (
          <>
            <kbd>E</kbd> {ITEM_NAMES[spell].take} ({spellEffect(spell)}{echoed && ', −1 ruch'})
            <br />
            <kbd>T</kbd> nie rzucaj
          </>
        ),
        tone: 'good',
      }
    }
    case 'spellCast':
      return { symbol: <SpellIcon spell={phase.spell} />, title: phase.spell === 'healing' ? 'Zmieniasz się!' : 'Znak płonie!', detail: phase.spell === 'healing' ? 'Znak wnika w ciebie, a ramiona porastają błoną.' : ghost ? 'Znak odlatuje, a zwój zostaje u ciebie.' : 'Pergamin obraca się w popiół.', tone: 'good' }
    case 'spellHit': {
      const more = ghost && readySpells(state).length > 0
      return {
        symbol: <SpellIcon spell={phase.spell} />,
        title: `Zadajesz ${damageText(SPELLS[phase.spell].damage)}!`,
        detail: `${ITEM_NAMES[phase.spell].name}. ${currentTile(state).monster?.hp === 0 ? foe.dead : more ? `Na następny zwój masz o ${SPELL_TIME_BONUS / 1000} s więcej!` : `Teraz kolej ${foe.of}.`}`,
        tone: 'good',
      }
    }
    case 'aim':
      return { symbol: <Pistol />, title: 'Celujesz w nogę…', detail: 'Bezbłędne uniki dały ci czas na strzał.', tone: 'good' }
    case 'shot':
      return {
        symbol: <Pistol />,
        title: `Trafiasz w nogę: ${damageText(SHOT_DAMAGE)}!`,
        detail: currentTile(state).monster?.hp === 0 ? foe.dead : phase.second ? 'Dwa strzały! Teraz twój atak.' : 'Szykuj palce: szybka sekwencja da ci drugi strzał!',
        tone: 'good',
      }
    case 'glow':
      return { symbol: <Die owner={kind} face={0} />, title: 'Światło oślepia potwora!', detail: 'Ogniki rozświetlają korytarze, a jego następny cios chybi.', tone: 'good' }
    case 'foeRolling':
      if (phase.blind) return { symbol: <Die owner={kind} face={0} rolling />, title: `Atak ${foe.of}`, detail: 'Oślepiony potwór macha na oślep…', tone: 'good' }
      return { symbol: <Die owner={kind} face={phase.face} rolling />, title: `Atak ${foe.of}`, detail: foe.rolls, tone: 'plain' }
    case 'foeStrike':
      if (phase.blind) return { symbol: <Die owner={kind} face={0} />, title: 'Bije na oślep!', detail: 'Światło Szamanki wciąż pali go w oczy.', tone: 'good' }
      return { symbol: <Die owner={kind} face={phase.face} />, title: foe.strikes, detail: foe.strikeDetail, tone: 'bad' }
    case 'foeHit':
      return phase.face === 0
        ? { symbol: <Die owner={kind} face={0} />, title: 'Pudło!', detail: phase.blind ? 'Oślepiony potwór nie trafia. Wzrok mu wraca.' : foe.missDetail, tone: 'good' }
        : { symbol: <Die owner={kind} face={phase.face} />, title: `Tracisz ${phase.face} HP!`, detail: isHelpless(state) ? `${foe.hitDetail} Opętane ciało bierze nogi za pas!` : `${foe.hitDetail} Dostajesz ${damageText(phase.face)}.`, tone: 'bad' }
    default:
      return { title: '', detail: '', tone: 'plain' }
  }
}

interface Props {
  state: GameState
  /** Miejsce w plecaku z zaklęciem, które rzuci klawisz E. */
  aimed: number
  onRoll: () => void
  /** Gracz sięga po zaklęcie, gdy potwór jest ogłuszony. */
  onCast: () => void
  /** Łowca wbija gwóźdź w dłoń albo zmienia się w bestię. */
  onNail: () => void
  onBeast: () => void
}

/**
 * Panel walki. Nagłówek, treść i pasek czasu mają stałe miejsce i wymiary, więc
 * między unikami, rzutami i wynikami nic w nim nie skacze.
 */
export function CombatPanel({ state, aimed, onRoll, onCast, onNail, onBeast }: Props) {
  const { phase, phaseId } = state
  // Podczas uników przed zjawą na płytce nie ma potwora.
  const { monster } = currentTile(state)
  const dodging = phase.name === 'dodge' || phase.name === 'dodgeResult'
  const haunted = dodging && isScare(phase.by)
  const kind = monster?.kind ?? 'rat'
  const view = dodging ? describeDodge(phase) : describe(state, kind, aimed, { onNail, onBeast })
  const waiting = phase.name === 'playerRoll'
  const click = waiting || phase.name === 'fate' ? onRoll : phase.name === 'stunned' && !phase.spell ? onCast : undefined
  const lost = phase.name === 'playerHit' ? blowOf(state, phase) : phase.name === 'spellHit' ? SPELLS[phase.spell].damage : phase.name === 'shot' ? SHOT_DAMAGE : 0
  // Miejsce na drugą kostkę czeka przez całą walkę, więc tekst nigdy się nie przesuwa.
  const player = currentPlayer(state)
  const extraDie = haunted || phase.name === 'morph' ? null : extraDieOf(player)
  const rolled = phase.name === 'playerRolling' || phase.name === 'playerStrike' || phase.name === 'playerHit' ? phase.extra : null

  return (
    <div
      role="dialog"
      aria-labelledby="walka-tytul"
      className={click ? 'window window--combat window--click' : 'window window--combat'}
      data-late={phase.name === 'event' && phase.boss}
      data-debut={phase.name === 'event' && phase.event === 'monster' && phase.meeting === 'first' ? (phase.boss ? 'boss' : 'foe') : undefined}
      data-testid="panel-walki"
      data-foe={haunted ? phase.by : kind}
      onClick={click}
    >
      <PixelCanvas width={212} height={64} draw={panelFrame} className="window__frame" />
      <header className="window__header" data-testid="walka-naglowek">
        <h2 id="walka-tytul" className="label label--foe">
          {haunted ? 'Zjawa' : MONSTER_TEXT[kind].name}
        </h2>
        {monster && !haunted && (
          <div data-testid="zycie-potwora" data-hp={monster.hp} role="img" aria-label={`Życie potwora: ${monster.hp} z ${MONSTERS[kind].hp}`}>
            <Hearts size="small" hp={monster.hp} max={MONSTERS[kind].hp} lost={lost} />
          </div>
        )}
      </header>
      <div className="window__body combat" data-fencing={extraDie !== null && !view.keys} data-keys={Boolean(view.keys)}>
        {!view.keys && <div className="combat__symbol">{view.symbol}</div>}
        <div className="combat__text" data-tone={view.tone} aria-live="assertive">
          <strong data-testid="walka-wynik">{view.title}</strong>
          <span>{view.detail}</span>
        </div>
        {view.keys && (
          <div className="combat__keys" data-testid="klawisze" data-wanted={dodging ? phase.keys.join('') : ''}>
            {DODGE_KEYS.map((key) => (
              <Keycap key={key} letter={key} state={view.keys!(key)} />
            ))}
          </div>
        )}
        {extraDie && !view.keys && (
          <div className="combat__extra" data-testid="druga-kostka" data-face={rolled}>
            {(rolled !== null || waiting) && <SmallDie faces={extraDie} owner={player.beast ? 'beast' : isGhost(player) ? 'ghost' : 'fencer'} face={rolled ?? Math.max(...extraDie)} rolling={phase.name === 'playerRolling'} />}
          </div>
        )}
      </div>
      <footer className="window__footer timer" data-testid="walka-stopka">
        {(phase.name === 'dodge' || phase.name === 'stunned') && (
          <div key={phaseId} className="timer__bar" style={{ animationDuration: `${phase.ms}ms` }} />
        )}
      </footer>
    </div>
  )
}

const SPELL_PAINT: Record<SpellKind, (buffer: PixelBuffer) => void> = {
  pain: drawItemIcon('pain'),
  death: drawItemIcon('death'),
  healing: drawItemIcon('healing'),
}
const SpellIcon = ({ spell }: { spell: SpellKind }) => <PixelCanvas width={DIE} height={DIE} draw={SPELL_PAINT[spell]} label={ITEM_NAMES[spell].name} />

const Pistol = () => <PixelCanvas width={DIE} height={DIE} draw={drawPistol} label="Pistolet" />

const KEY_COLORS: Record<KeyState, Color> = { idle: C.greyDark, wanted: C.yellow, held: C.greenLight, failed: C.red }

function Keycap({ letter, state }: { letter: string; state: KeyState }) {
  const paint = useCallback((buffer: PixelBuffer) => drawKeycap(buffer, letter, KEY_COLORS[state], state === 'held'), [letter, state])
  return (
    <div className="keycap" data-state={state} data-testid={`klawisz-${letter}`}>
      <PixelCanvas width={KEY} height={KEY} draw={paint} label={letter} />
    </div>
  )
}

/** Turlanie: przypadkowe ścianki, coraz wolniej, a na końcu właściwy wynik. */
function tumble(faces: readonly number[], face: number, time: number, seed: number): readonly [shown: number, spin: number] {
  const t = Math.min(1, time / 0.72)
  const step = Math.floor(18 * (1 - (1 - t) ** 2))
  return [t >= 1 ? face : faces[Math.floor(hash2(step, seed) * faces.length)], (1 - t) ** 2 * 11]
}

function SmallDie({ faces, owner, face, rolling }: { faces: readonly number[]; owner: 'fencer' | 'ghost' | 'beast'; face: number; rolling: boolean }) {
  const paint = useCallback(
    (buffer: PixelBuffer, time: number) => {
      const [shown, spin] = rolling ? tumble(faces, face, time, 9) : [face, 0]
      // Kostka bestii ma sześć ścian, a pozostałe – cztery.
      if (owner === 'beast') drawDie(buffer, 'bestia', shown, -spin)
      else drawSmallDie(buffer, shown, -spin, owner === 'ghost')
    },
    [faces, owner, face, rolling],
  )
  return <PixelCanvas width={SMALL_DIE[0]} height={SMALL_DIE[1]} draw={paint} fps={rolling ? 30 : 0} label={rolling ? undefined : `Druga kostka: ${face || 'pudło'}`} />
}

function Die({ owner, face, rolling = false, rewinding = false }: { owner: DieOwner; face: number; rolling?: boolean; rewinding?: boolean }) {
  const paint = useCallback(
    (buffer: PixelBuffer, time: number) => {
      const faces = owner === 'player' ? [1, 2, 3, 4, 5, 6] : owner === 'bestia' ? BEAST_DIE : MONSTERS[owner].die
      // Gdy czas się cofa, kostka odturlowuje cały swój rzut.
      const clock = rewinding ? Math.max(0, 0.72 - Math.max(0, time - 1.3) * 0.6) : time
      const [shown, spin] = rolling || rewinding ? tumble(faces, face, clock, 7) : [face, 0]
      drawDie(buffer, owner, shown, spin)
    },
    [owner, face, rolling, rewinding],
  )
  return <PixelCanvas width={DIE} height={DIE} draw={paint} fps={rolling || rewinding ? 30 : 0} label={rolling ? undefined : `Kostka: ${face || 'pudło'}`} />
}

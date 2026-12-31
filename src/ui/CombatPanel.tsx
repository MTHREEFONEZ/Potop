import { useCallback, type ReactNode } from 'react'
import { DODGE_KEYS, MONSTERS, SPELL_ACCURACY, SPELL_TIME_BONUS, SPELLS } from '../game/config.ts'
import { bestWeapon, currentPlayer, currentTile, damageOf, extraDieOf, fearPenalty, isFencing, isGhost, isScare, readySpell, weaponBonus } from '../game/reducer.ts'
import type { GameState, MonsterKind, SpellKind } from '../game/types.ts'
import { C, type Color } from '../render/palette.ts'
import { hash2, type PixelBuffer } from '../render/spray.ts'
import { Hearts } from './Hearts.tsx'
import { drawDie, drawFrame, drawItemIcon, drawKeycap, drawSmallDie, SMALL_DIE, type DieOwner } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { damageText, GHOST_STRIKE, ITEM_NAMES, MONSTER_TEXT, STRIKE_NAMES } from './text.ts'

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

/** Co zaklęcie zrobi w walce, w nawiasie po nazwie. */
const spellEffect = (spell: SpellKind): string => (spell === 'healing' ? 'odlot do źródła' : `−${SPELLS[spell].damage}`)

const CHORD_TEXT = ['Wciśnij klawisz!', 'Wciśnij dwa naraz!', 'Wciśnij trzy naraz!'] as const

/** Sekwencja uników: przed potworem i przed zjawą wygląda tak samo, zmienia się tylko stawka. */
function describeDodge(phase: Extract<GameState['phase'], { name: 'dodge' | 'dodgeResult' }>): View {
  const { by, keys, attack, total } = phase
  if (phase.name === 'dodge') {
    return {
      keys: (key) => (phase.held.includes(key) ? 'held' : keys.includes(key) ? 'wanted' : 'idle'),
      title: `Unik ${attack} z ${total}`,
      detail: CHORD_TEXT[keys.length - 1],
      tone: 'plain',
    }
  }
  const { outcome } = phase
  const foe = isScare(by) ? null : MONSTER_TEXT[by]
  if (outcome !== 'dodged') {
    return {
      keys: (key) => (keys.includes(key) ? 'failed' : 'idle'),
      title: outcome === 'tooSlow' ? 'Za wolno!' : 'Zły klawisz!',
      detail: foe ? `Pierwszy cios należy do ${foe.of}.` : 'Zjawa cię dosięga.',
      tone: 'bad',
    }
  }
  const last = attack === total
  return {
    keys: (key) => (keys.includes(key) ? 'held' : 'idle'),
    title: last ? 'Uniki udane!' : 'Unik!',
    detail: !last ? 'Kolejny atak już leci…' : foe ? 'To ty zaczynasz walkę.' : 'Zjawa trafia w pustkę i znika.',
    tone: 'good',
  }
}

function describe(state: GameState, kind: MonsterKind): View {
  const { phase } = state
  const foe = MONSTER_TEXT[kind]
  const player = currentPlayer(state)
  const bonus = weaponBonus(player)
  const fencing = isFencing(player)
  const ghost = isGhost(player)
  const paired = extraDieOf(player) !== null
  // Pełny strach osłabia każdy rzut.
  const penalty = fearPenalty(player)
  const extras = [bonus > 0 && `+${bonus} z broni`, penalty > 0 && `−${penalty} ze strachu`].filter(Boolean).join(', ')
  const promise = extras ? `Do wyniku: ${extras}.` : 'Ile wypadnie, tyle zadasz obrażeń.'
  switch (phase.name) {
    case 'event':
      return {
        keys: () => 'idle',
        title: foe[phase.meeting],
        detail: 'Palce na klawisze!',
        tone: 'bad',
      }
    case 'playerRoll':
      return {
        symbol: <Die owner="player" face={6} />,
        title: 'Twój atak',
        detail: (
          <>
            <kbd>Spacja</kbd> rzuć {paired ? 'kośćmi' : 'kością'}
            {extras && ` (${extras})`}
          </>
        ),
        tone: 'plain',
      }
    case 'playerRolling':
      return { symbol: <Die owner="player" face={phase.face} rolling />, title: paired ? 'Rzucasz kośćmi…' : 'Rzucasz kością…', detail: promise, tone: 'plain' }
    case 'playerStrike':
      return { symbol: <Die owner="player" face={phase.face} />, title: fencing ? 'Tniesz dwoma mieczami!' : ghost ? GHOST_STRIKE : STRIKE_NAMES[bestWeapon(player.weapons) ?? 'knife'], detail: promise, tone: 'plain' }
    case 'playerHit': {
      const { face, extra } = phase
      const damage = damageOf(player, phase)
      const dice = extra === null ? `Kostka ${face}` : `Kostki ${face} + ${extra || 'pudło'}`
      const stunned = damage > 0 && readySpell(state) >= 0
      const sum = extras ? `${dice}${penalty > 0 ? ` − strach ${penalty}` : ''}${bonus > 0 ? ` + broń ${bonus}` : ''}. ` : ''
      return {
        symbol: <Die owner="player" face={phase.face} />,
        title: damage > 0 ? `Zadajesz ${damageText(damage)}!` : 'Pudło ze strachu!',
        detail: sum + (currentTile(state).monster?.hp === 0 ? foe.dead : stunned ? 'Cios ogłusza potwora!' : `Teraz kolej ${foe.of}.`),
        tone: damage > 0 ? 'good' : 'bad',
      }
    }
    case 'stunned': {
      const spell = phase.spell ?? (player.items[readySpell(state)] as SpellKind)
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
            <kbd>E</kbd> {ITEM_NAMES[spell].take} ({spellEffect(spell)})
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
      const more = ghost && readySpell(state) >= 0
      return {
        symbol: <SpellIcon spell={phase.spell} />,
        title: `Zadajesz ${damageText(SPELLS[phase.spell].damage)}!`,
        detail: `${ITEM_NAMES[phase.spell].name}. ${currentTile(state).monster?.hp === 0 ? foe.dead : more ? `Na następny zwój masz o ${SPELL_TIME_BONUS / 1000} s więcej!` : `Teraz kolej ${foe.of}.`}`,
        tone: 'good',
      }
    }
    case 'foeRolling':
      return { symbol: <Die owner={kind} face={phase.face} rolling />, title: `Atak ${foe.of}`, detail: foe.rolls, tone: 'plain' }
    case 'foeStrike':
      return { symbol: <Die owner={kind} face={phase.face} />, title: foe.strikes, detail: foe.strikeDetail, tone: 'bad' }
    case 'foeHit':
      return phase.face === 0
        ? { symbol: <Die owner={kind} face={0} />, title: 'Pudło!', detail: foe.missDetail, tone: 'good' }
        : { symbol: <Die owner={kind} face={phase.face} />, title: `Tracisz ${phase.face} HP!`, detail: `${foe.hitDetail} Dostajesz ${damageText(phase.face)}.`, tone: 'bad' }
    default:
      return { title: '', detail: '', tone: 'plain' }
  }
}

interface Props {
  state: GameState
  onRoll: () => void
  /** Gracz sięga po zaklęcie, gdy potwór jest ogłuszony. */
  onCast: () => void
}

/**
 * Panel walki. Nagłówek, treść i pasek czasu mają stałe miejsce i wymiary, więc
 * między unikami, rzutami i wynikami nic w nim nie skacze.
 */
export function CombatPanel({ state, onRoll, onCast }: Props) {
  const { phase, phaseId } = state
  // Podczas uników przed zjawą na płytce nie ma potwora.
  const { monster } = currentTile(state)
  const dodging = phase.name === 'dodge' || phase.name === 'dodgeResult'
  const haunted = dodging && isScare(phase.by)
  const kind = monster?.kind ?? 'rat'
  const view = dodging ? describeDodge(phase) : describe(state, kind)
  const waiting = phase.name === 'playerRoll'
  const click = waiting ? onRoll : phase.name === 'stunned' && !phase.spell ? onCast : undefined
  const lost = phase.name === 'playerHit' ? damageOf(currentPlayer(state), phase) : phase.name === 'spellHit' ? SPELLS[phase.spell].damage : 0
  // Miejsce na drugą kostkę czeka przez całą walkę, więc tekst nigdy się nie przesuwa.
  const player = currentPlayer(state)
  const extraDie = haunted ? null : extraDieOf(player)
  const rolled = phase.name === 'playerRolling' || phase.name === 'playerStrike' || phase.name === 'playerHit' ? phase.extra : null

  return (
    <div
      role="dialog"
      aria-labelledby="walka-tytul"
      className={click ? 'window window--combat window--click' : 'window window--combat'}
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
            {(rolled !== null || waiting) && <SmallDie faces={extraDie} ghostly={isGhost(player)} face={rolled ?? Math.max(...extraDie)} rolling={phase.name === 'playerRolling'} />}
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

function SmallDie({ faces, ghostly, face, rolling }: { faces: readonly number[]; ghostly: boolean; face: number; rolling: boolean }) {
  const paint = useCallback(
    (buffer: PixelBuffer, time: number) => {
      const [shown, spin] = rolling ? tumble(faces, face, time, 9) : [face, 0]
      drawSmallDie(buffer, shown, -spin, ghostly)
    },
    [faces, ghostly, face, rolling],
  )
  return <PixelCanvas width={SMALL_DIE[0]} height={SMALL_DIE[1]} draw={paint} fps={rolling ? 30 : 0} label={rolling ? undefined : `Druga kostka: ${face || 'pudło'}`} />
}

function Die({ owner, face, rolling = false }: { owner: DieOwner; face: number; rolling?: boolean }) {
  const paint = useCallback(
    (buffer: PixelBuffer, time: number) => {
      const [shown, spin] = rolling ? tumble(owner === 'player' ? [1, 2, 3, 4, 5, 6] : MONSTERS[owner].die, face, time, 7) : [face, 0]
      drawDie(buffer, owner, shown, spin)
    },
    [owner, face, rolling],
  )
  return <PixelCanvas width={DIE} height={DIE} draw={paint} fps={rolling ? 30 : 0} label={rolling ? undefined : `Kostka: ${face || 'pudło'}`} />
}

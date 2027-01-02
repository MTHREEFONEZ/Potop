import { useState, type ReactNode } from 'react'
import { DEFAULT_WORLD, MONSTERS, SIZES } from '../game/config.ts'
import { mapSize } from '../game/dungeon.ts'
import { encountersOf } from '../game/encounters.ts'
import { MONSTER_KINDS } from '../game/reducer.ts'
import type { DungeonSize, Lighting, MonsterKind, Prowling, World } from '../game/types.ts'
import { C } from '../render/palette.ts'
import { monsterMark } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { isKey, turnOf, useKeyboard, walkOf } from './hooks.ts'
import { drawFrame } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { ITEM_NAMES, LIGHTING_TEXT, MONSTER_TEXT, PROWLING_TEXT, SIZE_TEXT } from './text.ts'

const WINDOW = { width: 346, height: 206 }
const MARK = 9
const frame = (b: PixelBuffer) => drawFrame(b, C.green, 96)

const PROWLINGS = Object.keys(PROWLING_TEXT) as Prowling[]
const DUNGEON_SIZES = Object.keys(SIZE_TEXT) as DungeonSize[]
const LIGHTINGS = Object.keys(LIGHTING_TEXT) as Lighting[]

/** Wiersze okna, od góry; ostatni to przyciski. */
const ROW = { size: 0, prowling: 1, monsters: 2, lighting: 3, buttons: 4 } as const
const ROWS = 5

/** Kliknięcie nie może odebrać grze klawiatury. */
const keepFocus = (event: { preventDefault: () => void }) => event.preventDefault()

const cycle = <T,>(items: readonly T[], from: T, step: number): T => items[(items.indexOf(from) + step + items.length) % items.length]

interface Props {
  world: World
  onChange: (world: World) => void
  onStart: () => void
  onCancel: () => void
}

/** Ustawienia świata przed grą. Okno ma stały rozmiar, a opisy stałe miejsce, więc nic nie skacze. */
export function WorldChoice({ world, onChange, onStart, onCancel }: Props) {
  const [row, setRow] = useState<number>(ROW.size)
  const [kind, setKind] = useState<MonsterKind>(MONSTER_KINDS[0])
  const [button, setButton] = useState<0 | 1>(1)
  const { prowling, monsters, lighting, size } = world
  const toggle = (which: MonsterKind) =>
    onChange({ ...world, monsters: MONSTER_KINDS.filter((other) => monsters.includes(other) !== (other === which)) })
  const reset = () => onChange(DEFAULT_WORLD)

  useKeyboard((event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const space = event.code === 'Space'
    // Inaczej przeglądarka kliknęłaby jeszcze raz przycisk pod fokusem.
    if (space || event.key === 'Enter' || event.key === 'Tab' || event.key.startsWith('Arrow')) event.preventDefault()
    if (event.repeat) return
    const side = turnOf(event)
    const step = event.key === 'Tab' ? (event.shiftKey ? -1 : 1) : -walkOf(event)
    if (event.key === 'Escape') onCancel()
    else if (step !== 0) setRow((row + step + ROWS) % ROWS)
    else if (side !== 0) {
      if (row === ROW.size) onChange({ ...world, size: cycle(DUNGEON_SIZES, size, side) })
      else if (row === ROW.prowling) onChange({ ...world, prowling: cycle(PROWLINGS, prowling, side) })
      else if (row === ROW.monsters) setKind(cycle(MONSTER_KINDS, kind, side))
      else if (row === ROW.lighting) onChange({ ...world, lighting: cycle(LIGHTINGS, lighting, side) })
      else setButton(button === 0 ? 1 : 0)
    } else if (row === ROW.monsters && (space || isKey(event, 'E'))) toggle(kind)
    else if (row === ROW.buttons && button === 0 && (space || event.key === 'Enter')) reset()
    else if (event.key === 'Enter' || (space && row === ROW.buttons)) onStart()
  })

  const option = (index: number, name: string, chosen: boolean, testId: string, onPick: () => void) => (
    <button
      key={testId}
      type="button"
      role="radio"
      aria-checked={chosen}
      tabIndex={-1}
      className="world__option"
      data-chosen={chosen}
      data-testid={testId}
      onMouseDown={keepFocus}
      onClick={() => {
        setRow(index)
        onPick()
      }}
    >
      {name}
    </button>
  )

  const action = (index: 0 | 1, text: string, testId: string, onPick: () => void) => (
    <button
      type="button"
      tabIndex={-1}
      className="menu__button"
      data-focused={row === ROW.buttons && button === index}
      data-testid={testId}
      onMouseMove={() => {
        setRow(ROW.buttons)
        setButton(index)
      }}
      onMouseDown={keepFocus}
      onClick={onPick}
    >
      {text}
    </button>
  )

  const group = (index: number, title: string, note: ReactNode, choices: ReactNode, role: 'radiogroup' | 'group') => (
    <section className="world__row" data-focused={row === index} role={role} aria-label={title}>
      <h3 className="world__title">{title}</h3>
      <div className="world__choices">{choices}</div>
      <p className="world__note" data-testid={`opis-${index}`}>
        {note}
      </p>
    </section>
  )

  // W jasnym lochu niespokojne potwory nie mają dokąd iść.
  const stuck = prowling === 'restless' && lighting === 'exhibition'

  return (
    <div className="shade">
      <div role="dialog" aria-modal="true" aria-labelledby="swiat-tytul" className="window window--world" data-testid="okno">
        <PixelCanvas {...WINDOW} draw={frame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="swiat-tytul" className="label">
            Ustawienia świata
          </h2>
          <span className="hint">
            <kbd>W</kbd> <kbd>S</kbd> wiersz <kbd>A</kbd> <kbd>D</kbd> wybór <kbd>Spacja</kbd> zaznacz
          </span>
        </header>
        <div className="world">
          {group(
            ROW.size,
            'Wielkość lochu',
            <SizeNote world={world} />,
            DUNGEON_SIZES.map((name) => option(ROW.size, SIZE_TEXT[name].name, name === size, `przelacz-${name}`, () => onChange({ ...world, size: name }))),
            'radiogroup',
          )}
          {group(
            ROW.prowling,
            'Agresywność potworów',
            stuck ? 'Na wystawie nie ma ciemnych korytarzy, więc nigdzie nie pójdą.' : PROWLING_TEXT[prowling].text,
            PROWLINGS.map((name) => option(ROW.prowling, PROWLING_TEXT[name].name, name === prowling, `przelacz-${name}`, () => onChange({ ...world, prowling: name }))),
            'radiogroup',
          )}
          {group(
            ROW.monsters,
            'Potwory w grze',
            <MonsterNote kind={kind} monsters={monsters} />,
            MONSTER_KINDS.map((which) => (
              <button
                key={which}
                type="button"
                role="checkbox"
                aria-checked={monsters.includes(which)}
                tabIndex={-1}
                className="world__monster"
                data-chosen={monsters.includes(which)}
                data-focused={row === ROW.monsters && kind === which}
                data-testid={`przelacz-${which}`}
                onMouseMove={() => {
                  setRow(ROW.monsters)
                  setKind(which)
                }}
                onMouseDown={keepFocus}
                onClick={() => {
                  setKind(which)
                  toggle(which)
                }}
              >
                <span className="world__box" />
                <PixelCanvas width={MARK} height={MARK} draw={monsterMark(which)} />
                <span className="world__name">{MONSTER_TEXT[which].short}</span>
              </button>
            )),
            'group',
          )}
          {group(
            ROW.lighting,
            'Źródła światła',
            LIGHTING_TEXT[lighting].text,
            LIGHTINGS.map((name) => option(ROW.lighting, LIGHTING_TEXT[name].name, name === lighting, `przelacz-${name}`, () => onChange({ ...world, lighting: name }))),
            'radiogroup',
          )}
        </div>
        <footer className="window__footer" data-testid="okno-stopka">
          <button type="button" tabIndex={-1} className="hint hint--button" data-testid="wroc-do-postaci" onMouseDown={keepFocus} onClick={onCancel}>
            <kbd>Esc</kbd> zmień postać
          </button>
          {action(0, 'Domyślne', 'swiat-domyslne', reset)}
          {action(1, 'Do lochu!', 'do-lochu', onStart)}
          <span className="hint">
            <kbd>Enter</kbd> graj
          </span>
        </footer>
      </div>
    </div>
  )
}

/** Ile czego będzie w lochu tej wielkości, z wybranymi potworami. */
function SizeNote({ world: { monsters, size } }: { world: World }) {
  const counts = encountersOf(monsters, size)
  const chests = counts.get('chest')!
  const beasts = [...counts.values()].reduce((sum, count) => sum + count, 0) - chests
  return (
    <>
      Płytki: {mapSize(SIZES[size])}, potwory: {beasts}, skrzynie: {chests}.
    </>
  )
}

/** Opis wskazanego potwora, a gdy czegoś przez wybór zabraknie – ostrzeżenie. */
function MonsterNote({ kind, monsters }: { kind: MonsterKind; monsters: readonly MonsterKind[] }) {
  if (monsters.length === 0) return <span className="world__warning">Bez potworów w komnatach są same skrzynie, ale bez kluczy.</span>
  if (!monsters.includes('keeper')) return <span className="world__warning">Bez klucznika nie zdobędziesz kluczy, więc skrzyń nie otworzysz.</span>
  const { hp, drop, boss } = MONSTERS[kind]
  if (boss && !monsters.includes(kind)) return <span className="world__warning">Bez Zebera gra się nie skończy: nikt nie policzy punktów.</span>
  return (
    <>
      {MONSTER_TEXT[kind].name}: życie {hp}, {boss ? 'boss. Czai się w drugiej połowie lochu, a jego śmierć kończy grę' : drop ? `zostawia ${ITEM_NAMES[drop].take}` : 'siedzi w kałuży, a kto go pokona, rzuca na kogoś kłódkę'}.
    </>
  )
}

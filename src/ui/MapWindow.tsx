import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import { discovered, mapSizeOf, sameCell, tileAt } from '../game/dungeon.ts'
import { currentPlayer } from '../game/reducer.ts'
import type { Cell, GameState, Phase, Tile } from '../game/types.ts'
import { C, PLAYER_LOOKS } from '../render/palette.ts'
import { drawMap, fitMap, LEGEND, mapCellAt, monsterMark, ZOOM_LEVELS, type MapChoice } from '../render/plan.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { turnOf, useKeyboard, walkOf, zoomStep } from './hooks.ts'
import { drawFrame } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { MONSTER_TEXT, PROWLING_TEXT, wayTo } from './text.ts'

const MAP = { width: 212, height: 132 }
/** Mapa z listą obok jest węższa: w oknie teleportu i w dużej mapie z legendą. */
const NARROW_MAP = { width: 176, height: 132 }
const LEGEND_MARK = 9
const mapFrame = (b: PixelBuffer) => drawFrame(b, C.green, 90)
const prowlFrame = (b: PixelBuffer) => drawFrame(b, C.rose, 92)
const portalFrame = (b: PixelBuffer) => drawFrame(b, C.teal, 91)

/** Skala mapy dopasowana do okna; margines zostawia miejsce na ramkę zaznaczenia. */
const viewOf = (state: GameState, { width, height }: { width: number; height: number }, focus?: Cell) => fitMap(state, width - 4, height - 4, focus)

/** O tyle pikseli przesuwa mapę jedno naciśnięcie klawisza. */
const PAN = 14
/** Z tym powiększeniem otwiera się mapa. */
const FIRST_ZOOM = 2

/** Mapa lochu: otwiera się na aktywnym graczu, a potem można ją przesuwać i przybliżać. Okno ma stały rozmiar. */
export function MapWindow({ state, onClose }: { state: GameState; onClose: () => void }) {
  /** O ile pikseli od gracza odjechał środek mapy. */
  const [{ zoom, x, y }, setView] = useState({ zoom: FIRST_ZOOM, x: 0, y: 0 })
  const { cell: center } = currentPlayer(state)
  const paint = useCallback(
    (buffer: PixelBuffer, time: number) => drawMap(buffer, state, { cell: ZOOM_LEVELS[zoom], center, shift: [-x, -y], spotlight: true, time }),
    [state, center, zoom, x, y],
  )
  /** Mapy nie da się zgubić: w środku okna zawsze jest jakiś kawałek lochu. */
  const keep = (at: number, axis: 'x' | 'y', size: number) => {
    const all = Object.values(state.tiles).map((tile) => tile[axis] - center[axis])
    return Math.round(Math.max(Math.min(...all) * size, Math.min(Math.max(...all) * size, at)))
  }
  const pan = (right: number, down: number) =>
    setView((now) => ({ ...now, x: keep(now.x + right, 'x', ZOOM_LEVELS[now.zoom]), y: keep(now.y + down, 'y', ZOOM_LEVELS[now.zoom]) }))
  const magnify = (step: number) =>
    setView((now) => {
      const next = Math.max(0, Math.min(ZOOM_LEVELS.length - 1, now.zoom + step))
      const grows = ZOOM_LEVELS[next] / ZOOM_LEVELS[now.zoom]
      return { zoom: next, x: Math.round(now.x * grows), y: Math.round(now.y * grows) }
    })
  useKeyboard((event) => {
    const [right, down] = [turnOf(event) * PAN, -walkOf(event) * PAN]
    if (right !== 0 || down !== 0) pan(right, down)
    else if (event.code === 'Space') setView((now) => ({ ...now, x: 0, y: 0 }))
    else magnify(zoomStep(event))
  })
  const held = useRef<{ x: number; y: number } | null>(null)
  return (
    <div className="shade" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="mapa-tytul" className="window window--map" data-testid="okno-mapy" data-zoom={zoom} data-at={`${x},${y}`} onClick={(event) => event.stopPropagation()}>
        <PixelCanvas width={292} height={168} draw={mapFrame} className="window__frame" />
        <header className="window__header">
          <h2 id="mapa-tytul" className="label">
            Mapa lochu
          </h2>
          <span className="hint" data-testid="odkryte">
            odkryte płytki: {discovered(state.tiles)} z {mapSizeOf(state.tiles)}
          </span>
          <button type="button" tabIndex={-1} className="hint hint--button" data-testid="zamknij-mape" onMouseDown={(event) => event.preventDefault()} onClick={onClose}>
            <kbd>M</kbd> zamknij
          </button>
        </header>
        <div className="window__body map map--narrow">
          <div
            className="map__drag"
            data-testid="mapa"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId)
              held.current = { x: event.clientX, y: event.clientY }
            }}
            onPointerMove={(event) => {
              if (!held.current) return
              const scale = event.currentTarget.clientWidth / NARROW_MAP.width
              const [right, down] = [Math.trunc((held.current.x - event.clientX) / scale), Math.trunc((held.current.y - event.clientY) / scale)]
              // Reszta z dzielenia zostaje na następny ruch, więc mapa nie ucieka spod kursora.
              held.current = { x: held.current.x - right * scale, y: held.current.y - down * scale }
              pan(right, down)
            }}
            onPointerUp={() => (held.current = null)}
            onPointerCancel={() => (held.current = null)}
            onWheel={(event) => magnify(-Math.sign(event.deltaY))}
          >
            <PixelCanvas {...NARROW_MAP} draw={paint} fps={12} label="Mapa odkrytego lochu" />
          </div>
          <ul className="legend">
            {LEGEND.map(({ name, draw }) => (
              <li key={name}>
                <PixelCanvas width={LEGEND_MARK} height={LEGEND_MARK} draw={draw} /> {name}
              </li>
            ))}
          </ul>
        </div>
        <span className="hint map__pan" data-testid="przesuwanie">
          <kbd>WSAD</kbd> albo mysz: przesuń <kbd>+</kbd> <kbd>-</kbd> albo kółko: przybliż <kbd>Spacja</kbd> do gracza
        </span>
      </div>
    </div>
  )
}

/** Tyle wierszy mieści się obok mapy. */
const PROWL_ROWS = 10

/** Tura potworów: na mapie widać, jak przechodzą na inne pola. Trwa sama z siebie. */
export function ProwlWindow({ state, phase }: { state: GameState; phase: Extract<Phase, { name: 'prowl' }> }) {
  const { moves } = phase
  const paint = useCallback(
    (buffer: PixelBuffer, time: number) => drawMap(buffer, state, { ...viewOf(state, MAP, moves[0].path[0]), time }),
    [state, moves],
  )
  const rows = moves.map(({ monster, path, breaks }) => {
    const end = path[path.length - 1]
    const victims = state.players.flatMap((player, index) => (!player.downed && sameCell(player.cell, end) ? [PLAYER_LOOKS[index]] : []))
    const steps = path.length - 1
    return { kind: monster.kind, victims, steps: breaks ? 'kruszy gruz' : steps === 1 ? '1 pole' : `${steps} ${steps < 5 ? 'pola' : 'pól'}` }
  })
  // Atak jest najważniejszy, więc nie może zniknąć pod końcem listy.
  rows.sort((a, b) => b.victims.length - a.victims.length)
  const shown = rows.length > PROWL_ROWS ? rows.slice(0, PROWL_ROWS - 1) : rows
  return (
    <div className="shade">
      <div role="dialog" aria-modal="true" aria-labelledby="potwory-tytul" className="window window--map" data-testid="okno" data-moves={moves.length}>
        <PixelCanvas width={292} height={168} draw={prowlFrame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="potwory-tytul" className="label label--prowl">
            Tura potworów
          </h2>
          <span className="hint">{PROWLING_TEXT[state.world.prowling].turn}</span>
        </header>
        <div className="window__body map">
          <PixelCanvas {...MAP} draw={paint} fps={30} label="Mapa: potwory przechodzą na inne pola" />
          <ul className="legend" data-testid="wedrowki">
            {shown.map(({ kind, victims, steps }, index) => (
              <li key={index}>
                <PixelCanvas width={LEGEND_MARK} height={LEGEND_MARK} draw={monsterMark(kind)} />{' '}
                {victims.length > 0 ? <span style={{ color: victims[0].hex }}>{victims.length > 1 ? 'atakuje!' : `→ ${victims[0].name}`}</span> : steps}
              </li>
            ))}
            {rows.length > shown.length && <li>i jeszcze {rows.length - shown.length}</li>}
          </ul>
        </div>
      </div>
    </div>
  )
}

/** Co czeka po drugiej stronie – tyle, ile widać też na mapie. */
function describe(tile: Tile): { text: string; danger: boolean } {
  if (tile.monster) return { text: `${MONSTER_TEXT[tile.monster.kind].short}!`, danger: true }
  if (tile.chest) return { text: 'skrzynia', danger: false }
  if (tile.items.length > 0) return { text: 'łup na ziemi', danger: false }
  return { text: tile.lit ? 'jasna komnata' : 'ciemna komnata', danger: false }
}

interface PortalProps {
  state: GameState
  phase: Extract<Phase, { name: 'portal' }>
  onAim: (index: number) => void
  onTravel: () => void
  onCancel: () => void
}

/** Mapa z teleportami do wyboru: klawiszami, na liście albo wprost na mapie. */
export function PortalWindow({ state, phase, onAim, onTravel, onCancel }: PortalProps) {
  const { options, choice } = phase
  const from = currentPlayer(state).cell
  const view = useMemo(() => viewOf(state, NARROW_MAP, options[choice]), [state, options, choice])
  const paint = useCallback(
    (buffer: PixelBuffer, time: number) => {
      const targets: MapChoice = { cells: options, chosen: choice }
      drawMap(buffer, state, { ...view, time }, targets)
    },
    [state, view, options, choice],
  )
  const chosenRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    chosenRef.current?.scrollIntoView({ block: 'nearest' })
  }, [choice])

  /** Numer teleportu pod kursorem albo -1. */
  const under = (event: MouseEvent<HTMLElement>): number => {
    const box = event.currentTarget.getBoundingClientRect()
    const x = ((event.clientX - box.left) / box.width) * NARROW_MAP.width
    const y = ((event.clientY - box.top) / box.height) * NARROW_MAP.height
    const cell = mapCellAt(view, NARROW_MAP.width, NARROW_MAP.height, x, y)
    return options.findIndex((option) => sameCell(option, cell))
  }

  return (
    <div className="shade">
      <div role="dialog" aria-modal="true" aria-labelledby="teleport-tytul" className="window window--map" data-testid="okno" data-choice={choice} data-options={options.length}>
        <PixelCanvas width={292} height={168} draw={portalFrame} className="window__frame" />
        <header className="window__header" data-testid="okno-naglowek">
          <h2 id="teleport-tytul" className="label label--portal">
            Dokąd cię przenieść?
          </h2>
          <span className="map__keys">
            <button type="button" tabIndex={-1} className="hint hint--strong hint--button" data-testid="przenies" onMouseDown={(event) => event.preventDefault()} onClick={onTravel}>
              <kbd>Enter</kbd> wejdź
            </button>
            <button type="button" tabIndex={-1} className="hint hint--button" data-testid="zostan" onMouseDown={(event) => event.preventDefault()} onClick={onCancel}>
              <kbd>Esc</kbd> zostań
            </button>
          </span>
        </header>
        <div className="window__body map map--narrow">
          <div
            className="map__pick"
            data-testid="mapa-teleportow"
            onMouseDown={(event) => event.preventDefault()}
            onClick={(event) => {
              const index = under(event)
              if (index < 0) return
              onAim(index)
              onTravel()
            }}
          >
            <PixelCanvas {...NARROW_MAP} draw={paint} fps={8} label="Mapa z teleportami do wyboru" />
          </div>
          <ul className="portals" data-testid="teleporty">
            {options.map((cell, index) => {
              const { text, danger } = describe(tileAt(state.tiles, cell)!)
              return (
                <li key={index}>
                  <button
                    ref={index === choice ? chosenRef : undefined}
                    type="button"
                    tabIndex={-1}
                    className="portal"
                    data-focused={index === choice}
                    data-testid={`przelacz-${index + 1}`}
                    data-cell={`${cell.x},${cell.y}`}
                    onMouseMove={() => index !== choice && onAim(index)}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => {
                      onAim(index)
                      onTravel()
                    }}
                  >
                    <kbd>{index + 1}</kbd>
                    <span data-danger={danger}>{text}</span>
                    <span>{wayTo(from, cell)}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </div>
  )
}

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { DODGE_KEYS, GNOME_HEXES } from './game/config.ts'
import { belongingsOf, canCrawl, currentPlayer, HEROES, idleState, isBotTurn, isCombat, isIntro, isSpell, nextHero, readySpells, slotOfKey } from './game/reducer.ts'
import type { HeroKind } from './game/types.ts'
import { CombatPanel } from './ui/CombatPanel.tsx'
import { Camera } from './render/camera.ts'
import { canDraw } from './render/gpu.ts'
import { DEFAULT_ZOOM, ZOOM_LEVELS } from './render/plan.ts'
import { FinaleWindow } from './ui/FinaleWindow.tsx'
import { FinishLane } from './ui/FinishLane.tsx'
import { HandoverWindow } from './ui/HandoverWindow.tsx'
import { HeroChoice } from './ui/HeroChoice.tsx'
import { isKey, turnOf, walkOf, useBot, useGame, useKeyboard, useKeyRelease, useMouseGrab, useMoving, useScale, zoomStep } from './ui/hooks.ts'
import { HintBar, Hud } from './ui/Hud.tsx'
import { Grimoire, HexTarget, LockTimer } from './ui/HexWindow.tsx'
import { HuntPanel } from './ui/HuntPanel.tsx'
import { DropWindow, LootWindow } from './ui/LootWindow.tsx'
import { SpellChoice } from './ui/SpellChoice.tsx'
import { SpellScroll } from './ui/SpellScroll.tsx'
import { MapWindow, PortalWindow, ProwlWindow } from './ui/MapWindow.tsx'
import { Banner, DamageNumber, Fatality, ScareWarning, Unsupported } from './ui/Overlays.tsx'
import { PausedContext } from './ui/paused.ts'
import { PauseMenu } from './ui/PauseMenu.tsx'
import { RoostPanel } from './ui/RoostPanel.tsx'
import { SceneView } from './ui/SceneView.tsx'
import { useSettings } from './ui/settings.ts'
import { useSounds } from './ui/useSounds.ts'
import { Spectate } from './ui/Spectate.tsx'
import { TileChoice } from './ui/TileChoice.tsx'
import { TitleScreen, Vista } from './ui/TitleScreen.tsx'
import { WeaponSwap } from './ui/WeaponSwap.tsx'
import { WorldChoice } from './ui/WorldChoice.tsx'

/** Klawisz uniku; reszta klawiatury w tym czasie się nie liczy, więc trzymane W nie psuje uniku. */
const dodgeKeyOf = (event: KeyboardEvent): string | undefined => DODGE_KEYS.find((key) => isKey(event, key))

/** Przeglądarka zgłasza ten sam Esc dwa razy: jako utratę kursora i jako klawisz. */
const SAME_ESC = 250

/** Kto trzyma H dłużej niż tyle ms, tylko zagląda: karta zwija się, gdy puści klawisz. */
const PEEK = 400

/** Co robią klawisze F i R u tych postaci, które mają na nich swoje umiejętności. */
const SKILL_KEYS: Partial<Record<HeroKind, { F: 'scout' | 'horn' | 'grimoire'; R: 'fly' | 'bury' | 'grimoire' }>> = { papug: { F: 'scout', R: 'fly' }, wernyhora: { F: 'horn', R: 'bury' }, krasnal: { F: 'grimoire', R: 'grimoire' } }

const isConfirm = (event: KeyboardEvent): boolean => event.key === 'Enter' || event.code === 'Space'

export default function App() {
  const [paused, setPaused] = useState(false)
  /** Opcje otwarte z ekranu tytułowego, a nie z pauzy. */
  const [tuning, setTuning] = useState(false)
  const pausedAt = useRef(0)
  const [settings, setSettings] = useSettings()
  const [state, dispatch] = useGame(paused)
  const scale = useScale()
  const [focusedCard, setFocusedCard] = useState({ phaseId: -1, index: 0 })
  const [zoom, setZoom] = useState<number>(DEFAULT_ZOOM)
  const [mapOpen, setMapOpen] = useState(false)
  const [helpOpen, setHelpOpen] = useState(false)
  /** Kiedy klawisz H rozwinął kartę; null, gdy ją zwinął. */
  const helpedAt = useRef<number | null>(null)
  const [supported] = useState(canDraw)
  const [camera] = useState(() => new Camera())
  useBot(state, dispatch, camera, paused)
  const playMenuSound = useSounds(state, camera, paused, settings.volume)
  /** Oczy własnej postaci, gdy tura jest cudza. */
  const [body] = useState(() => new Camera())
  const [wantsBody, setWantsBody] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const { phase, phaseId } = state
  const watching = isBotTurn(state)
  // Każda cudza tura zaczyna się od podglądu.
  if (!watching && wantsBody) setWantsBody(false)
  const inside = watching && wantsBody

  // Podświetlenie broni albo zaklęcia dotyczy tylko bieżącego wyboru; nowy zaczyna od lewej.
  const focused = focusedCard.phaseId === phaseId ? focusedCard.index : 0
  const focusCard = (index: number) => setFocusedCard({ phaseId, index })
  const changeZoom = (step: number) => setZoom((now) => Math.max(0, Math.min(ZOOM_LEVELS.length - 1, now + step)))
  const mapVisible = mapOpen && phase.name !== 'finale' && (watching ? phase.name !== 'prowl' : phase.name === 'explore')
  const spell = !watching && (phase.name === 'stunned' || phase.name === 'ritual') ? phase.spell : !watching && phase.name === 'incant' ? phase.hex : null
  const drawing = spell !== null
  const ready = readySpells(state)
  const aimed = ready[focused] ?? -1
  // Jednego zaklęcia nie ma z czego wybierać: wystarczy panel walki.
  const choosing = !watching && phase.name === 'stunned' && !drawing && ready.length > 1
  const castAimed = () => dispatch({ type: 'useItem', slot: aimed })
  /** Człowiek wybiera postać; gdy wybiera bot, tylko patrzymy. */
  const picking = phase.name === 'heroes' && phase.plan === null
  const shaping = phase.name === 'world'
  /** Na ekranie tytułowym, przy wyborze postaci i ustawieniach świata Esc nie otwiera pauzy. */
  const menu = phase.name === 'title' || phase.name === 'plunge' || picking || shaping
  const handover = phase.name === 'handover'
  /** Okno z wynikiem obsługuje klawisze samo. */
  const finished = phase.name === 'finale'
  const windowOpen = finished || handover || mapVisible || drawing || choosing || picking || shaping || (!watching && (phase.name === 'choose' || phase.name === 'portal' || phase.name === 'swap' || phase.name === 'hunt' || phase.name === 'roost' || phase.name === 'drop' || phase.name === 'loot' || phase.name === 'grimoire' || phase.name === 'hex'))
  // Okna leżą w tym samym miejscu, więc karta na ten czas znika, a potem wraca.
  const help = helpOpen && !windowOpen && !isIntro(phase)
  const pause = () => {
    pausedAt.current = performance.now()
    setPaused(true)
  }
  const resume = () => {
    if (performance.now() - pausedAt.current > SAME_ESC) setPaused(false)
  }
  const [grabbed, grab] = useMouseGrab(mainRef, windowOpen || paused || watching, pause)
  useMoving(camera, !mapVisible && !paused && !watching)
  useMoving(body, !mapVisible && !paused && inside, false)
  useEffect(() => {
    for (const eyes of [camera, body]) eyes.tune(settings.mouse / 100, settings.keys / 100)
  }, [camera, body, settings])

  const restart = (again: boolean) => {
    setMapOpen(false)
    setHelpOpen(false)
    dispatch({ type: 'restart', seed: Math.floor(Math.random() * 2 ** 31), again })
  }
  const pickHero = () => dispatch({ type: 'pickHero' })
  const enterWorld = () => {
    dispatch({ type: 'enterWorld' })
    // Zaraz potem zaczyna się gra, więc od razu chwytamy kursor.
    grab()
  }

  useKeyboard((event) => {
    // W pauzie i w opcjach klawisze obsługuje ich okno.
    if (paused || tuning || finished) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (event.code === 'Space' || event.key.startsWith('Arrow')) event.preventDefault()
    if (event.repeat) return
    // Duża mapa ma własne powiększenie.
    if (!mapVisible) changeZoom(zoomStep(event))

    if (mapVisible) {
      if (isKey(event, 'M') || event.key === 'Escape') setMapOpen(false)
      return
    }
    if (isKey(event, 'H') && !windowOpen && !isIntro(phase)) {
      helpedAt.current = helpOpen ? null : event.timeStamp
      setHelpOpen(!helpOpen)
      return
    }
    if (watching) {
      if (event.key === 'Escape') pause()
      else if (isKey(event, 'P')) setWantsBody((now) => !now)
      else if (isKey(event, 'M')) setMapOpen(true)
      return
    }
    // W tych oknach Esc rezygnuje z wyboru.
    if (event.key === 'Escape' && !menu && phase.name !== 'portal' && phase.name !== 'swap' && phase.name !== 'hunt' && phase.name !== 'roost' && phase.name !== 'drop' && phase.name !== 'grimoire' && !drawing) {
      pause()
      return
    }

    const left = turnOf(event) === -1
    const right = turnOf(event) === 1

    switch (phase.name) {
      case 'heroes':
        if (!picking) break
        // Koło kręci się w prawo na D, więc nad worek przylatuje postać z lewej, a na A ta z prawej.
        if (left || right) dispatch({ type: 'aimHero', hero: nextHero(phase.choice, right ? -1 : 1, phase.chosen) })
        else if (Number(event.key) >= 1 && Number(event.key) <= HEROES.length) dispatch({ type: 'aimHero', hero: HEROES[Number(event.key) - 1] })
        else if (isConfirm(event)) pickHero()
        else if (event.key === 'Escape') dispatch({ type: 'cancel' })
        break
      case 'parade':
        if (isConfirm(event)) dispatch({ type: 'skip' })
        break
      case 'handover':
        if (isConfirm(event)) dispatch({ type: 'ready' })
        break
      case 'explore':
        if (isKey(event, 'E')) dispatch({ type: 'interact' })
        else if (isKey(event, 'F')) dispatch({ type: SKILL_KEYS[currentPlayer(state).hero]?.F ?? 'beast' })
        else if (isKey(event, 'R')) dispatch({ type: SKILL_KEYS[currentPlayer(state).hero]?.R ?? 'fly' })
        else if (isKey(event, 'G')) dispatch({ type: 'openPack' })
        else if (isKey(event, 'T')) dispatch({ type: 'endTurn' })
        else if (isKey(event, 'M')) setMapOpen(true)
        else if (/^[1-6]$/.test(event.key)) dispatch({ type: 'useItem', slot: slotOfKey(currentPlayer(state), Number(event.key)) })
        break
      case 'choose':
        if (left || right) dispatch({ type: 'rotate', step: right ? 1 : -1 })
        else if (event.key === '1' || event.key === '2') dispatch({ type: 'switchCard', card: Number(event.key) - 1 })
        else if (isConfirm(event)) dispatch({ type: 'placeTile' })
        break
      case 'grimoire':
      case 'hex':
      case 'hunt':
      case 'roost':
      case 'portal': {
        const { choice } = phase
        const { length } = phase.name === 'grimoire' ? GNOME_HEXES : phase.options
        const back = left || isKey(event, 'W') || event.key === 'ArrowUp'
        const next = right || isKey(event, 'S') || event.key === 'ArrowDown'
        // W księdze W i S wybierają zwój, który pójdzie z dymem.
        if (phase.name === 'grimoire' && walkOf(event) !== 0) {
          const count = currentPlayer(state).items.length
          dispatch({ type: 'switchCard', card: (phase.slot - walkOf(event) + count) % count })
        } else if (back || next) dispatch({ type: 'aimPortal', index: (choice + (next ? 1 : length - 1)) % length })
        else if (/^[1-9]$/.test(event.key)) dispatch({ type: 'aimPortal', index: Number(event.key) - 1 })
        else if (isConfirm(event)) dispatch({ type: 'travel' })
        else if (event.key === 'Escape') dispatch({ type: 'cancel' })
        break
      }
      case 'loot': {
        const count = belongingsOf(state.players[phase.victim]).length
        if (left || right) focusCard((focused + (right ? 1 : count - 1)) % count)
        else if (/^[1-6]$/.test(event.key)) dispatch({ type: 'takeLoot', index: Number(event.key) - 1 })
        else if (isConfirm(event)) dispatch({ type: 'takeLoot', index: focused })
        break
      }
      case 'drop': {
        const count = belongingsOf(currentPlayer(state)).length
        if (left || right) focusCard((focused + (right ? 1 : count - 1)) % count)
        else if (/^[1-6]$/.test(event.key)) dispatch({ type: 'dropItem', index: Number(event.key) - 1 })
        else if (isConfirm(event)) dispatch({ type: 'dropItem', index: focused })
        else if (event.key === 'Escape' || isKey(event, 'G')) dispatch({ type: 'cancel' })
        break
      }
      case 'swap':
        if (/^[1-4]$/.test(event.key)) dispatch({ type: 'swapWeapon', slot: Number(event.key) - 1 })
        else if (left || right) {
          const count = currentPlayer(state)[isSpell(phase.item) ? 'items' : 'weapons'].length
          focusCard((focused + (right ? 1 : count - 1)) % count)
        }
        else if (isConfirm(event)) dispatch({ type: 'swapWeapon', slot: focused })
        else if (event.key === 'Escape' || isKey(event, 'E')) dispatch({ type: 'cancel' })
        break
      case 'dodge': {
        const key = dodgeKeyOf(event)
        if (key) dispatch({ type: 'dodgeKey', key })
        break
      }
      case 'playerRoll':
      case 'fate':
        if (isConfirm(event)) dispatch({ type: 'roll' })
        else if (isKey(event, 'E') && phase.name === 'fate') dispatch({ type: 'nail' })
        else if (isKey(event, 'F') && phase.name === 'playerRoll') dispatch({ type: 'beast' })
        break
      case 'stunned':
        if (choosing && (left || right)) focusCard((focused + (right ? 1 : ready.length - 1)) % ready.length)
        else if (isKey(event, 'E') || (choosing && isConfirm(event))) castAimed()
        else if (/^[1-6]$/.test(event.key)) dispatch({ type: 'useItem', slot: slotOfKey(currentPlayer(state), Number(event.key)) })
        else if (isKey(event, 'T')) dispatch({ type: 'endTurn' })
        else if (event.key === 'Escape') dispatch({ type: 'cancel' })
        break
      case 'ritual':
      case 'incant':
        if (event.key === 'Escape') dispatch({ type: 'cancel' })
        break
      case 'downed':
      case 'rest':
        if (isKey(event, 'W') || event.key === 'ArrowUp') dispatch({ type: 'forward' })
        // Kto może się jeszcze czołgać, nie odda tury przypadkową spacją.
        else if (isKey(event, 'T') || (isConfirm(event) && !canCrawl(state))) dispatch({ type: 'endTurn' })
        break
    }
  })

  useKeyRelease((event) => {
    if (isKey(event, 'H') && helpedAt.current !== null) {
      if (event.timeStamp - helpedAt.current > PEEK) setHelpOpen(false)
      helpedAt.current = null
    }
    const key = dodgeKeyOf(event)
    if (key && phase.name === 'dodge' && !watching) dispatch({ type: 'dodgeRelease', key })
  })

  if (!supported) return <Unsupported />

  return (
    <PausedContext value={paused}>
      <main
        ref={mainRef}
        className="game"
        data-phase={phase.name}
        data-paused={paused}
        data-help={help}
        data-view={watching ? (inside ? 'postac' : 'podglad') : 'gra'}
        data-dir={currentPlayer(state).dir}
        style={{ '--px': `${scale.pixel}px`, '--view-w': scale.width, '--view-h': scale.height } as CSSProperties}
      >
        <SceneView state={state} camera={camera} body={body} inside={inside} width={scale.width} height={scale.height} grabbed={grabbed} paused={paused} onGrab={grab} dispatch={dispatch} />
        {(phase.name === 'title' || phase.name === 'plunge') && <Vista scale={scale} falling={phase.name === 'plunge'} />}
        {(phase.name === 'title' || phase.name === 'plunge') && (
          <TitleScreen falling={phase.name === 'plunge'} covered={tuning} playSound={playMenuSound} onStart={(players) => dispatch({ type: 'start', players })} onOptions={() => setTuning(true)} />
        )}
        {(phase.name === 'sack' || phase.name === 'heroes' || phase.name === 'possess' || phase.name === 'world' || phase.name === 'rouse' || phase.name === 'parade' || phase.name === 'wake') && (
          <HeroChoice state={state} phase={phase} width={scale.width} height={scale.height} onAim={(hero) => dispatch({ type: 'aimHero', hero })} onPick={pickHero} onCancel={() => dispatch({ type: 'cancel' })} onSkip={() => dispatch({ type: 'skip' })} />
        )}
        {shaping && <WorldChoice world={state.world} onChange={(world) => dispatch({ type: 'setWorld', world })} onStart={enterWorld} onCancel={() => dispatch({ type: 'cancel' })} />}
        {handover && <HandoverWindow state={state} phase={phase} onReady={() => dispatch({ type: 'ready' })} />}
        {!isIntro(phase) && phase.name !== 'wake' && !handover && !finished && (
          <Hud
            state={inside ? idleState(state) : state}
            watching={watching}
            zoom={zoom}
            help={help}
            onHelp={() => setHelpOpen(!helpOpen)}
            onUseItem={(slot) => watching || dispatch({ type: 'useItem', slot })}
            onUseKey={() => watching || dispatch({ type: 'useKey' })}
            onOpenMap={() => setMapOpen(true)}
            onEndTurn={() => dispatch({ type: 'endTurn' })}
          />
        )}
        {finished ? null : watching ? (
          phase.name !== 'prowl' && <Spectate state={state} inside={inside} onSwitch={() => setWantsBody(!inside)} />
        ) : (
          <HintBar state={state} grabbed={grabbed} />
        )}
        {!inside && <Banner state={state} />}
        {phase.name === 'gore' && !inside && <Fatality key={`f${phaseId}`} />}
        {!inside && <DamageNumber state={state} camera={camera} />}
        {!watching && phase.name === 'scareWarning' && <ScareWarning camera={camera} phase={phase} />}
        {!watching && isCombat(phase) && <CombatPanel state={state} aimed={aimed} onRoll={() => dispatch({ type: 'roll' })} onCast={castAimed} onNail={() => dispatch({ type: 'nail' })} onBeast={() => dispatch({ type: 'beast' })} />}
        {!watching && phase.name === 'hunt' && (
          <HuntPanel state={state} phase={phase} onAim={(index) => dispatch({ type: 'aimPortal', index })} onRun={() => dispatch({ type: 'travel' })} onCancel={() => dispatch({ type: 'cancel' })} />
        )}
        {!watching && phase.name === 'loot' && <LootWindow state={state} phase={phase} focused={focused} onFocus={focusCard} onTake={(index) => dispatch({ type: 'takeLoot', index })} />}
        {!watching && phase.name === 'roost' && (
          <RoostPanel state={state} phase={phase} onAim={(index) => dispatch({ type: 'aimPortal', index })} onFly={() => dispatch({ type: 'travel' })} onCancel={() => dispatch({ type: 'cancel' })} />
        )}
        {!watching && phase.name === 'drop' && <DropWindow state={state} focused={focused} onFocus={focusCard} onDrop={(index) => dispatch({ type: 'dropItem', index })} onCancel={() => dispatch({ type: 'cancel' })} />}
        {!watching && (phase.name === 'finish' || phase.name === 'blow') && <FinishLane phase={phase} phaseId={phaseId} onPress={(key, overlap) => dispatch({ type: 'finishKey', key, overlap })} />}
        {choosing && (
          <SpellChoice
            state={state}
            slots={ready}
            aimed={aimed}
            onAim={focusCard}
            onPick={(slot) => dispatch({ type: 'useItem', slot })}
          />
        )}
        {!watching && phase.name === 'grimoire' && (
          <Grimoire scrolls={currentPlayer(state).items} slot={phase.slot} choice={phase.choice} onBurn={(card) => dispatch({ type: 'switchCard', card })} onAim={(index) => dispatch({ type: 'aimPortal', index })} onOpen={() => dispatch({ type: 'travel' })} onCancel={() => dispatch({ type: 'cancel' })} />
        )}
        {!watching && phase.name === 'hex' && <HexTarget state={state} phase={phase} onAim={(index) => dispatch({ type: 'aimPortal', index })} onCast={() => dispatch({ type: 'travel' })} />}
        {!watching && phase.name === 'incant' && phase.ms !== null && <LockTimer key={phaseId} ms={phase.ms} />}
        {spell && <SpellScroll spell={spell} onDraw={(stroke) => dispatch({ type: 'drawSpell', stroke })} />}
        {!watching && phase.name === 'choose' && (
          <TileChoice
            state={state}
            phase={phase}
            onSwitch={(card) => dispatch({ type: 'switchCard', card })}
            onRotate={(step) => dispatch({ type: 'rotate', step })}
            onPlace={() => dispatch({ type: 'placeTile' })}
          />
        )}
        {!watching && phase.name === 'portal' && (
          <PortalWindow
            state={state}
            phase={phase}
            onAim={(index) => dispatch({ type: 'aimPortal', index })}
            onTravel={() => dispatch({ type: 'travel' })}
            onCancel={() => dispatch({ type: 'cancel' })}
          />
        )}
        {phase.name === 'prowl' && <ProwlWindow state={state} phase={phase} />}
        {!watching && phase.name === 'swap' && (
          <WeaponSwap
            found={phase.item}
            player={currentPlayer(state)}
            focused={focused}
            onFocus={focusCard}
            onSwap={(slot) => dispatch({ type: 'swapWeapon', slot })}
            onCancel={() => dispatch({ type: 'cancel' })}
          />
        )}
        {finished && <FinaleWindow state={state} onAgain={() => restart(true)} onMenu={() => restart(false)} />}
        {mapVisible && <MapWindow state={inside ? idleState(state) : state} onClose={() => setMapOpen(false)} />}
        {paused && <PauseMenu playSound={playMenuSound} settings={settings} onChange={setSettings} onResume={resume} />}
        {tuning && <PauseMenu optionsOnly playSound={playMenuSound} settings={settings} onChange={setSettings} onResume={() => setTuning(false)} />}
      </main>
    </PausedContext>
  )
}

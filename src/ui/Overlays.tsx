import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { CURSE, SPELLS } from '../game/config.ts'
import { currentPlayer, currentTile, damageOf, isBotTurn } from '../game/reducer.ts'
import type { GameState, Phase } from '../game/types.ts'
import { FOCAL, type Camera } from '../render/camera.ts'
import { QUARTER, turnBetween } from '../render/gaze.ts'
import { HEX, PLAYER_LOOKS } from '../render/palette.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawWarning, WARNING_SIZE } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { SprayText } from './SprayText.tsx'
import { MONSTER_TEXT } from './text.ts'

const CONTROLS: readonly (readonly [string, string])[] = [
  ['mysz', 'rozglądaj się'],
  ['W / S', 'idź i cofaj się; próg to ruch na następną płytkę'],
  ['A / D', 'przytrzymaj, żeby się obrócić; obracanie płytki'],
  ['Z X C V B', 'uniki: wciśnij podświetlone, czasem kilka naraz'],
  ['E', 'podnieś, zamień broń, otwórz skrzynię, zapal świecę, uzdrów się'],
  ['F', 'magia światła (tylko Szamanka, raz na turę)'],
  ['1–4', 'zaklęcie z plecaka, w walce albo poza nią; znak rysujesz myszą'],
  ['T', 'oddaj turę botowi'],
  ['P', 'w turze bota: przejdź na swoją postać albo wróć na podgląd'],
  ['M, + / −', 'mapa lochu; przybliżanie i oddalanie małej mapy'],
  ['Esc', 'pauza i opcje: szybkość obracania kamery'],
]

export function TitleScreen({ onStart }: { onStart: () => void }) {
  return (
    <div className="title" onClick={onStart} data-testid="tytul">
      <SprayText text="POTOP" color={HEX.green} size={5} />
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

/** Bez karty graficznej nie da się narysować lochu: mówimy, co z tym zrobić. */
export function Unsupported() {
  return (
    <main className="unsupported">
      <h1>Potop</h1>
      <p>Ta gra rysuje obraz kartą graficzną (WebGL 2), a przeglądarka jej teraz nie udostępnia.</p>
      <p>Włącz w ustawieniach przeglądarki „akcelerację sprzętową", uruchom ją ponownie i odśwież stronę.</p>
    </main>
  )
}

function bannerOf(state: GameState): { text: string; color: string } | null {
  const { phase } = state
  switch (phase.name) {
    case 'turnIntro':
      return { text: isBotTurn(state) ? 'TURA BOTA' : 'TWOJA TURA', color: PLAYER_LOOKS[state.current].hex }
    case 'event': {
      const { monster } = currentTile(state)
      if (!monster || phase.event === 'chest') return { text: 'SKARB!', color: HEX.yellow }
      // W turze potworów ekran należy nagle do zaatakowanego gracza: mówimy, do którego.
      const victim = phase.meeting === 'ambush' ? `GRACZ ${state.current + 1}: ` : ''
      return { text: victim + MONSTER_TEXT[monster.kind].banner, color: victim ? PLAYER_LOOKS[state.current].hex : HEX.rose }
    }
    case 'chestOpen':
      return { text: '+1 PUNKT!', color: HEX.yellow }
    case 'scareHit':
      return { text: phase.seen ? '-1 ŻYCIE!' : 'ZA PÓŹNO! -1', color: HEX.rose }
    case 'scareGone':
      return { text: 'UNIK!', color: HEX.greenLight }
    case 'curseStrike':
      return { text: `GRACZ ${phase.victim + 1}: ${state.players[phase.victim].downed ? 'PADA!' : `-${CURSE.strike}!`}`, color: PLAYER_LOOKS[phase.victim].hex }
    case 'curseBite':
      return { text: `UDRĘKA! -${CURSE.bite}`, color: HEX.pink }
    case 'batLand':
      return { text: 'OZDROWIENIE!', color: HEX.greenLight }
    case 'gust':
      return { text: 'PODMUCH WIATRU!', color: HEX.pale }
    case 'foeDead':
      return { text: 'ZWYCIĘSTWO!', color: HEX.greenLight }
    default:
      return null
  }
}

/** Duży napis na środku ekranu: zmiana tury, wydarzenie, zdobyty punkt. */
export function Banner({ state }: { state: GameState }) {
  const banner = bannerOf(state)
  if (!banner) return null
  const { phase } = state
  // Wysokim potworom napis nie może zasłaniać czaszki.
  const low = phase.name === 'event' && phase.event === 'monster' && currentTile(state).monster?.kind !== 'rat'
  const place = phase.name === 'turnIntro' ? 'banner banner--center' : low ? 'banner banner--low' : 'banner'
  return (
    <div className={place} data-testid="baner">
      <SprayText key={state.phaseId} text={banner.text} color={banner.color} size={3} />
    </div>
  )
}

/** Liczba, która wyskakuje przy ciosie: ile życia stracił potwór albo gracz. */
export function DamageNumber({ state, camera }: { state: GameState; camera: Camera }) {
  const { phase, phaseId } = state
  if (phase.name !== 'playerHit' && phase.name !== 'foeHit' && phase.name !== 'spellHit') return null
  const own = phase.name === 'foeHit'
  const damage = phase.name === 'foeHit' ? phase.face : phase.name === 'spellHit' ? SPELLS[phase.spell].damage : damageOf(currentPlayer(state), phase)
  const missed = damage === 0
  return (
    <DamageSpot key={phaseId} camera={camera} own={own} strong={own && !missed}>
      <SprayText text={missed ? 'PUDŁO!' : `-${damage}`} color={missed ? HEX.steel : own ? HEX.rose : HEX.yellow} size={missed ? 3 : Math.min(6, 3 + Math.ceil(damage / 3))} />
    </DamageSpot>
  )
}

/** We własnej walce liczba jest na środku, a w podglądzie – nad tym, kto oberwał. */
function DamageSpot({ camera, own, strong, children }: { camera: Camera; own: boolean; strong: boolean; children: ReactNode }) {
  const [mark] = useState(() => (own ? camera.marks?.player : camera.marks?.foe))
  const place = mark && { left: `${(mark.x - 0.5) * 200}%`, top: `${mark.y * 100}%` }
  return (
    <div className={strong ? 'damage damage--own' : 'damage'} style={place} data-testid="obrazenia" aria-hidden="true">
      {children}
    </div>
  )
}

const WARNING_TEXT = { ahead: 'tutaj!', left: 'z lewej!', right: 'z prawej!', behind: 'za tobą!' } as const

/** Gdzie pokazać wykrzyknik, gdy zjawa jest pod takim kątem od środka ekranu. */
function sideOf(angle: number): keyof typeof WARNING_TEXT {
  const away = Math.abs(angle)
  if (away < 0.8) return 'ahead'
  return away > 2.2 ? 'behind' : angle < 0 ? 'left' : 'right'
}

/** Migający wykrzyknik: przy krawędzi ekranu, od której skrada się zjawa, a gdy gracz się obraca – tam, gdzie ona jest. */
export function ScareWarning({ camera, phase }: { camera: Camera; phase: Extract<Phase, { name: 'scareWarning' }> }) {
  const ref = useRef<HTMLDivElement>(null)
  const { ms } = phase
  const paint = useCallback((buffer: PixelBuffer, time: number) => drawWarning(buffer, time, ms / 1000), [ms])
  const [side, setSide] = useState(() => sideOf(turnBetween(camera.yaw, phase.from * QUARTER)))
  useEffect(() => {
    let frame = requestAnimationFrame(function follow() {
      const angle = turnBetween(camera.yaw, phase.from * QUARTER)
      const x = 0.5 + (Math.tan(angle) * FOCAL * window.innerHeight) / window.innerWidth
      ref.current?.style.setProperty('--x', `${(x * 100).toFixed(1)}%`)
      setSide(sideOf(angle))
      frame = requestAnimationFrame(follow)
    })
    return () => cancelAnimationFrame(frame)
  }, [camera, phase])
  return (
    <div ref={ref} className="warning" data-side={side} data-testid="wykrzyknik" role="alert" aria-label={`Coś się skrada: ${WARNING_TEXT[side]}`}>
      <PixelCanvas width={WARNING_SIZE[0]} height={WARNING_SIZE[1]} draw={paint} fps={30} />
      <span className="label">{WARNING_TEXT[side]}</span>
      <div className="warning__time">
        <div className="timer__bar" style={{ animationDuration: `${ms}ms` }} />
      </div>
    </div>
  )
}

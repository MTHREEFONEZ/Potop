import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { BURN, CURSE, PERCH_HEAL, RUBBLE, SHOT_DAMAGE, SPELLS, TREASURE } from '../game/config.ts'
import { tileAt } from '../game/dungeon.ts'
import { blowOf, currentTile, isBotTurn, isHotseat } from '../game/reducer.ts'
import type { GameState, Phase } from '../game/types.ts'
import { FOCAL, type Camera } from '../render/camera.ts'
import { fatalityOf } from '../render/finisher.ts'
import { QUARTER, turnBetween } from '../render/gaze.ts'
import { HEX, PLAYER_LOOKS } from '../render/palette.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { drawWarning, WARNING_SIZE } from './icons.ts'
import { PixelCanvas } from './PixelCanvas.tsx'
import { SprayText } from './SprayText.tsx'
import { HEX_TEXT, ITEM_NAMES, MONSTER_TEXT, pointsText } from './text.ts'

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
      return { text: isBotTurn(state) ? 'TURA BOTA' : isHotseat(state) ? `TURA GRACZA ${state.current + 1}` : 'TWOJA TURA', color: PLAYER_LOOKS[state.current].hex }
    case 'event': {
      const { monster } = currentTile(state)
      if (!monster || phase.event === 'chest') return { text: 'SKARB!', color: HEX.yellow }
      // W turze potworów ekran należy nagle do zaatakowanego gracza: mówimy, do którego.
      const victim = phase.meeting === 'ambush' && state.players.length > 1 ? `GRACZ ${state.current + 1}: ` : ''
      // Imię bossa pada dopiero po jego skoku, żeby nie zdradzić go za wcześnie.
      return { text: victim + MONSTER_TEXT[monster.kind].banner, color: victim ? PLAYER_LOOKS[state.current].hex : HEX.rose }
    }
    case 'chestOpen':
      return { text: '+1 PUNKT!', color: HEX.yellow }
    case 'trophy':
      return { text: `+${pointsText(TREASURE)} PUNKTU!`, color: HEX.yellow }
    case 'scareHit':
      return { text: phase.seen ? '-1 ŻYCIE!' : 'ZA PÓŹNO! -1', color: HEX.rose }
    case 'scareGone':
      return { text: 'UNIK!', color: HEX.greenLight }
    case 'trip':
      return { text: 'BĘC!', color: HEX.orange }
    case 'hexStrike':
      return { text: `GRACZ ${phase.victim + 1}: ${HEX_TEXT[phase.hex].banner}`, color: PLAYER_LOOKS[phase.victim].hex }
    case 'curseStrike':
      return { text: `GRACZ ${phase.victim + 1}: ${state.players[phase.victim].downed ? 'PADA!' : `-${CURSE.strike}!`}`, color: PLAYER_LOOKS[phase.victim].hex }
    case 'maul':
      return { text: `GRACZ ${phase.victim + 1}: PADA!`, color: PLAYER_LOOKS[phase.victim].hex }
    case 'morph':
      return phase.into === 'beast' ? { text: 'BESTIA!', color: HEX.rose } : null
    case 'curseBite':
      return { text: `UDRĘKA! -${CURSE.bite}`, color: HEX.pink }
    case 'batLand':
      return { text: 'OZDROWIENIE!', color: HEX.greenLight }
    case 'gust':
      return { text: 'PODMUCH WIATRU!', color: HEX.pale }
    case 'glow':
      return phase.fighting ? { text: 'OŚLEPIONY!', color: HEX.greenLight } : null
    case 'lure':
      return tileAt(state.tiles, phase.target)?.monster ? { text: 'ZBITY Z TROPU!', color: HEX.greenLight } : { text: 'SKRZYNIA!', color: HEX.yellow }
    case 'horn':
      return { text: 'DO MNIE, ZEBEROPODOBNY!', color: HEX.pale }
    case 'bury':
      return { text: 'STROP SIĘ WALI!', color: HEX.rose }
    case 'crushed':
      return { text: `${phase.victims.map((victim) => `GRACZ ${victim + 1}`).join(', ')}: -${RUBBLE.damage} ŻYCIA!`, color: PLAYER_LOOKS[phase.victims[0]].hex }
    case 'dig':
      return phase.face >= RUBBLE.face ? { text: `KOSTKA: ${phase.face} – GRUZ PĘKA!`, color: HEX.greenLight } : { text: `KOSTKA: ${phase.face} – GRUZ TRZYMA`, color: HEX.steel }
    case 'weld':
      return { text: phase.into === 'wrecker' ? 'MIECZ ROZPIERDOLU!' : `ZESPAWANE: ${ITEM_NAMES[phase.into].name.toUpperCase()}!`, color: HEX.yellow }
    case 'ignite':
      return { text: 'PODPALONY!', color: '#9fd4ff' }
    case 'burn':
      return { text: `PŁONIE: -${BURN.damage}`, color: HEX.orange }
    case 'perch':
      return { text: `GRACZ ${phase.host + 1}: +${PERCH_HEAL} ŻYCIA!`, color: PLAYER_LOOKS[phase.host].hex }
    case 'gore':
      return { text: fatalityOf(phase).name, color: HEX.rose }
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
    <div className={place} data-brief={phase.name === 'gore'} data-late={(phase.name === 'event' && phase.boss) || phase.name === 'dig'} data-debut={phase.name === 'event' && phase.event === 'monster' && phase.meeting === 'first' ? (phase.boss ? 'boss' : 'foe') : undefined} data-testid="baner">
      <SprayText key={state.phaseId} text={banner.text} color={banner.color} size={3} />
    </div>
  )
}

/** Na koniec wykończeniówki: wielki, krwawy napis, który spada na ekran. */
export function Fatality() {
  return (
    <div className="fatality" data-testid="fatality" role="alert">
      <div className="fatality__text">
        <SprayText text="FATALITY" color="#c8101e" size={9} />
      </div>
    </div>
  )
}

/** Liczba, która wyskakuje przy ciosie: ile życia stracił potwór albo gracz. */
export function DamageNumber({ state, camera }: { state: GameState; camera: Camera }) {
  const { phase, phaseId } = state
  if (phase.name !== 'playerHit' && phase.name !== 'foeHit' && phase.name !== 'spellHit' && phase.name !== 'shot') return null
  const own = phase.name === 'foeHit'
  const damage = phase.name === 'foeHit' ? phase.face : phase.name === 'spellHit' ? SPELLS[phase.spell].damage : phase.name === 'shot' ? SHOT_DAMAGE : blowOf(state, phase)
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

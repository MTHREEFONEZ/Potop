import { DURATION } from '../game/config.ts'
import { phaseDuration } from '../game/reducer.ts'
import type { MonsterKind, Phase } from '../game/types.ts'
import { BOSS, CAST, smooth } from './camera.ts'
import { battered, finaleOf } from './finisher.ts'
import { DEBUT, debutKind, debutOf, isBossDebut } from './entrance.ts'
import { seenAt } from './closeup.ts'
import { drawBurst, drawSparkle } from './effects.ts'
import { LEAN, bladePoint, drawWeaponHand, type Outfit } from './hands.ts'
import { C, tones } from './palette.ts'
import { Brush, hash2, type Ink, type PixelBuffer, type Surface } from './spray.ts'
import { hopAt } from './anatomy.ts'
import { BLADE_SPAN, type Blade } from './weapons.ts'

// Ruch w walce: gdzie w danej chwili jest potwór, gdzie broń gracza i co widać po ciosach.

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
/** Łuk od 0 przez 1 z powrotem do 0. */
const arc = (t: number): number => Math.sin(clamp01(t) * Math.PI)

/** Skok w twarz: jak blisko jest łeb (0–1) i jak rozwarty dziób; null, gdy boss stoi u siebie. */
export function lungeOf(phase: Phase, elapsed: number): { near: number; jaw: number } | null {
  if (phase.name !== 'event' || !phase.boss || isBossDebut(phase) || elapsed < BOSS.leaps || elapsed > BOSS.back) return null
  const leap = clamp01((elapsed - BOSS.leaps) / (BOSS.lands - BOSS.leaps))
  const off = smooth((elapsed - BOSS.lets) / (BOSS.back - BOSS.lets))
  // Gdy już jest przy twarzy, skrzeczy i kłapie dziobem.
  const screech = 0.86 + Math.sin(elapsed * 0.045) * 0.14
  return { near: leap * leap * (1 - off), jaw: mix(0.2, screech, leap) * (1 - off * 0.6) }
}

/** Jak szczelnie skrzydła zamykają wyjścia: 0 – wcale, 1 – całkiem. */
export function gateOf(phase: Phase, elapsed: number): number {
  if (phase.name === 'event') return smooth((elapsed - (isBossDebut(phase) ? DEBUT.lands + 150 : BOSS.shuts)) / 750)
  return phase.name === 'foeDead' ? 1 - smooth((elapsed - 350) / 900) : 1
}

export interface FoeStance {
  /** Przesunięcie od środka płytki: w głąb, w prawo i w górę, w płytkach. */
  ahead: number
  side: number
  lift: number
  jaw: number
  swipe: number
  /** Przewrót ciała w radianach. */
  turn: number
  stretch: [number, number]
  hurt: boolean
  /** 1 – cały, 0 – rozsypał się w pył. */
  solid: number
  eyesOnly: boolean
  /** Oczy zgasły. */
  dead: boolean
  /** 0–1: ogłuszony po ciosie kręci głową i skacze z nogi na nogę. */
  dizzy: number
  /** 0–1: jak szeroko boss rozkłada skrzydła. */
  flare: number
  /** 0–1: boss przypada do ziemi i z łbem wysuniętym do przodu wpatruje się w ofiarę. */
  rage: number
  /** O ile potwór jest odwrócony od gracza, w radianach. */
  spin: number
}

/** Jak martwy potwór leży na podłodze: szczur rozpłaszczony na boku, a szkielety padają jak długie. Bies wali się na bok. */
const LYING_RAT = { turn: -1.5, side: -0.1, lift: 0.068, stretch: [0.6, 1.08] } as const
const LYING_SKELETON = { turn: -1.52, side: -0.2, lift: 0.055, stretch: [0.9, 1] } as const

const LYING_BIES = { turn: -1.45, side: -0.12, lift: 0.1, stretch: [0.8, 1] } as const
/** Zeber osuwa się na brzuch, a skrzydła opadają na niego. */
const LYING_ZEBER = { turn: -0.5, side: -0.05, lift: 0.02, stretch: [1.06, 0.52] } as const
type Lying = { turn: number; side: number; lift: number; stretch: readonly [number, number] }
const lyingOf = (kind: MonsterKind): Lying => (kind === 'rat' ? LYING_RAT : kind === 'bies' ? LYING_BIES : kind === 'zeber' ? LYING_ZEBER : LYING_SKELETON)

/** Poza potwora w każdej chwili walki. Szczur skacze, a szkielety twardo stąpają. */
export function foeStance(kind: MonsterKind, phase: Phase, elapsed: number, time: number, damage: number, tall: number): FoeStance {
  const pose = poseIn(phase, elapsed, time, damage, lyingOf(kind))
  const debut = debutKind(phase, kind)
  if (debut) return Object.assign(pose, { ahead: 0.17, eyesOnly: false, lift: 0 }, debutOf(debut, elapsed).stance)
  const finale = finaleOf(phase, elapsed)
  if (finale) {
    battered(pose, finale, time, tall)
    return pose
  }
  // Wąpierz wisi nad ziemią, dopóki nie padnie.
  const hover = kind === 'wapierz' ? (0.055 + Math.sin(time * 2.1) * 0.008) * Math.max(0, 1 - Math.abs(pose.turn) / 1.2) : 0
  if (kind !== 'rat') {
    // Reszta jest wyższa od szczura: stoi głębiej, żeby było widać głowę.
    pose.ahead = Math.max(-0.04, pose.ahead + 0.07)
    if (!pose.dead) {
      pose.lift *= 0.18
      pose.side *= 0.7
      pose.turn *= 0.55
    }
  }
  pose.lift += hover
  if (kind === 'utopiec') pose.lift -= wadeOf(phase, elapsed, time) * tall
  if (kind === 'zeber') zeberStance(pose, phase, elapsed, time)
  if (pose.dizzy > 0 && !pose.dead) {
    // Przeskakuje z nogi na nogę i chwieje się w stronę tej, na której stoi.
    const hop = hopAt(time)
    pose.side += hop * 0.022 * pose.dizzy
    pose.lift += Math.abs(hop) * 0.014 * pose.dizzy
    pose.turn -= hop * 0.09 * pose.dizzy
    pose.jaw = mix(pose.jaw, 0.45, pose.dizzy)
  }
  return pose
}

/** Jak głęboko w kałuży stoi utopiec (część jego wzrostu): w walce po uda, przy ciosie wyskakuje, a poza walką wystaje mu tylko głowa. */
function wadeOf(phase: Phase, elapsed: number, time: number): number {
  const t = clamp01(elapsed / (phaseDuration(phase) ?? 1))
  switch (phase.name) {
    case 'explore':
      return 0.74 + Math.sin(time * 0.9) * 0.05
    case 'foeDead':
      return 0.3 * (1 - smooth(t * 2.5))
    case 'event':
      return mix(0.8, 0.3, smooth((elapsed - 480) / 380))
    case 'foeStrike':
      return 0.3 - arc(t) * 0.26
    case 'dodge':
      return 0.3 + smooth(t * 1.4) * 0.12
    case 'dodgeResult':
      return 0.42 * (1 - arc(t))
    default:
      return 0.3 + Math.sin(time * 1.7) * 0.015
  }
}

/** Zeber nie skacze: pilnuje wyjść z rozłożonymi skrzydłami, a wejście ma własne. */
function zeberStance(pose: FoeStance, phase: Phase, elapsed: number, time: number): void {
  if (phase.name === 'explore') return
  if (phase.name === 'foeDead') {
    pose.solid = 1 - clamp01((elapsed - 450) / 900)
    return
  }
  // Jest długi, więc staje głębiej od innych.
  pose.ahead += 0.05
  pose.flare = 0.5 + Math.sin(time * 1.3) * 0.12
  // Nie spuszcza z ofiary oczu, tylko przy ciosach i w bólu się prostuje.
  pose.rage = phase.name === 'playerHit' || phase.name === 'spellHit' || phase.name === 'shot' ? 0.2 : phase.name === 'foeStrike' ? 1 - pose.swipe * 0.5 : 0.8
  if (phase.name === 'event') {
    const lunge = lungeOf(phase, elapsed)
    pose.eyesOnly = elapsed < BOSS.shuts
    pose.ahead = 0.26 - 0.05 * smooth((elapsed - BOSS.shuts) / 500)
    pose.lift = 0
    pose.flare = smooth((elapsed - BOSS.shuts) / 700) * (elapsed > BOSS.back ? 0.7 : 1)
    pose.jaw = elapsed > BOSS.back ? 0.5 + Math.sin(elapsed * 0.02) * 0.4 : 0.15
    // Przed skokiem przysiada.
    const crouch = smooth((elapsed - BOSS.leaps + 320) / 300) * (elapsed < BOSS.back ? 1 : 0)
    pose.stretch = [1 + crouch * 0.05, 1 - crouch * 0.1]
    if (lunge) pose.jaw = lunge.jaw
  } else if (phase.name === 'foeStrike' || phase.name === 'dodgeResult' || phase.name === 'foeHit') {
    pose.flare = Math.max(pose.flare, pose.swipe)
  }
}

function poseIn(phase: Phase, elapsed: number, time: number, damage: number, LYING: Lying): FoeStance {
  const pose: FoeStance = {
    ahead: 0.1,
    side: 0,
    lift: 0,
    jaw: 0.18 + Math.max(0, Math.sin(time * 2.2)) * 0.2,
    swipe: 0,
    turn: 0,
    stretch: [1, 1],
    hurt: false,
    solid: 1,
    eyesOnly: false,
    dead: false,
    dizzy: 0,
    flare: 0,
    rage: 0,
    spin: 0,
  }
  const t = clamp01(elapsed / (phaseDuration(phase) ?? 1))
  switch (phase.name) {
    case 'event': {
      // Z ciemności widać najpierw same oczy, potem potwór wyskakuje.
      pose.eyesOnly = elapsed < 480
      const jump = clamp01((elapsed - 480) / 380)
      pose.ahead = 0.34 - 0.24 * smooth(jump)
      pose.lift = arc(jump) * 0.09
      if (elapsed > 860) pose.jaw = 0.5 + Math.sin(elapsed * 0.02) * 0.5
      break
    }
    case 'dodge':
      pose.ahead = 0.1 - 0.07 * t
      pose.jaw = 0.35 + t * 0.65
      pose.side = Math.sin(elapsed * 0.02) * 0.006 * (1 + t * 2)
      pose.swipe = 0.42 * smooth(t * 1.6)
      break
    case 'dodgeResult': {
      const leap = arc(elapsed / DURATION.dodgeResult)
      pose.jaw = 1
      pose.swipe = clamp01(0.42 + elapsed / 420)
      if (phase.outcome === 'dodged') {
        // Skacze obok, gdy kamera uchyla się w przeciwną stronę.
        const way = phase.attack % 2 ? -1 : 1
        pose.ahead = 0.06 - leap * 0.2
        pose.side = leap * 0.17 * way
        pose.lift = leap * 0.12
        pose.turn = -leap * 0.35 * way
      } else {
        pose.ahead = 0.06 - 0.16 * smooth(elapsed / 160)
      }
      break
    }
    case 'foeStrike': {
      // Przysiad, a z niego skok z rozwartą paszczą i uniesioną łapą.
      const crouch = smooth(t / 0.42)
      const leap = clamp01((t - 0.42) / 0.58)
      const fly = leap * leap
      pose.ahead = 0.1 + crouch * 0.06 - fly * 0.28
      pose.lift = Math.sin(leap * Math.PI * 0.72) * 0.11
      pose.stretch = leap > 0 ? [1 - arc(leap) * 0.06, 1 + arc(leap) * 0.12] : [1 + crouch * 0.12, 1 - crouch * 0.2]
      pose.jaw = leap > 0 ? 0.35 + leap * 0.65 : 0.3 - crouch * 0.25
      pose.swipe = leap * 0.62
      if (phase.face === 0) pose.side = fly * 0.12
      break
    }
    case 'foeHit': {
      const back = smooth((elapsed - 130) / 420)
      pose.swipe = elapsed < 260 ? 0.62 + (elapsed / 260) * 0.38 : 0
      pose.jaw = 1 - back * 0.7
      if (phase.face === 0) {
        // Pudło: przelatuje obok, przewraca się i otrząsa.
        const fly = smooth(elapsed / 260)
        const home = smooth((elapsed - 560) / 420)
        pose.ahead = mix(mix(-0.12, -0.02, fly), 0.1, home)
        pose.side = mix(mix(0.12, 0.27, fly), 0, home)
        pose.lift = arc((elapsed + 160) / 420) * 0.06 + arc((elapsed - 560) / 420) * 0.03
        pose.turn = -arc(elapsed / 620) * 0.55
      } else {
        pose.ahead = mix(-0.18, 0.1, back)
        pose.lift = 0.085 * (1 - back) + arc(back) * 0.03
        pose.stretch = [1 + arc(back) * 0.05, 1 - arc(back) * 0.06]
      }
      break
    }
    case 'playerHit': {
      if (damage === 0) {
        // Pudło: potwór uchyla się i szczerzy zęby.
        const dodge = arc(elapsed / 420)
        pose.side = dodge * 0.09
        pose.turn = -dodge * 0.2
        pose.jaw = 0.3 + arc(elapsed / 900) * 0.7
        break
      }
      const force = 0.5 + phase.face / 6
      const kick = arc(elapsed / 460) * force
      pose.hurt = elapsed < 130 || (elapsed > 210 && elapsed < 270)
      pose.ahead = 0.1 + kick * 0.09
      pose.side = kick * 0.05
      pose.turn = -kick * 0.32
      pose.stretch = [1 + kick * 0.05, 1 - kick * 0.09]
      pose.jaw = 0.3 + arc(elapsed / 700) * 0.7
      // Także po śmiertelnym ciosie stoi i się chwieje: dobija go dopiero wykończeniówka.
      pose.dizzy = smooth((elapsed - 380) / 350)
      break
    }
    case 'shot': {
      // Kula trafia w nogę: kolano ucieka, a całe ciało leci na bok.
      const since = elapsed - SHOT.fires
      const kick = since < 0 ? 0 : arc(since / 520)
      pose.hurt = since > 0 && since < 110
      pose.side = kick * 0.05
      pose.turn = kick * 0.34
      pose.stretch = [1 + kick * 0.05, 1 - kick * 0.12]
      pose.jaw = since > 0 ? 0.3 + arc(since / 700) * 0.7 : 0.4
      pose.dizzy = since > 0 ? 0.5 * smooth(since / 300) : 0
      break
    }
    case 'glow': {
      // Blask wypala oczy: potwór odskakuje i rzuca łbem na boki.
      const since = elapsed - CAST.burst
      if (since < 0) break
      const pain = 1 - smooth((since - 500) / 500)
      pose.hurt = since < 200
      pose.ahead = 0.1 + 0.08 * smooth(since / 150)
      pose.turn = Math.sin(since * 0.03) * 0.24 * pain
      pose.side = Math.sin(since * 0.041) * 0.03 * pain
      pose.jaw = 1
      pose.dizzy = smooth(since / 400)
      break
    }
    case 'foeRolling':
      if (phase.blind) pose.dizzy = 0.8
      break
    case 'stunned':
      // Pod koniec potwór dochodzi do siebie.
      pose.dizzy = 1 - smooth((elapsed - phase.ms + 700) / 700)
      break
    case 'spellCast':
      pose.dizzy = 1
      break
    case 'spellHit': {
      // Ból wygina potwora i rzuca nim na boki.
      const pain = 1 - smooth((elapsed - 700) / 500)
      pose.hurt = elapsed < 140 || (elapsed > 260 && elapsed < 330) || (elapsed > 480 && elapsed < 530)
      pose.side = Math.sin(elapsed * 0.043) * 0.03 * pain
      pose.turn = Math.sin(elapsed * 0.031) * 0.2 * pain
      pose.ahead = 0.1 + arc(elapsed / 900) * 0.05
      pose.stretch = [1 - pain * 0.05, 1 + Math.sin(elapsed * 0.026) * 0.07 * pain]
      pose.jaw = 0.25 + pain * 0.75
      pose.dizzy = smooth((elapsed - 700) / 400)
      break
    }
    case 'ignite':
    case 'burn': {
      // Ogień rzuca nim na boki.
      const since = phase.name === 'ignite' ? elapsed - 620 : elapsed
      if (since < 0) break
      const pain = 1 - smooth((since - 600) / 500)
      pose.hurt = since < 120 || (since > 240 && since < 310)
      pose.side = Math.sin(since * 0.047) * 0.03 * pain
      pose.turn = Math.sin(since * 0.033) * 0.22 * pain
      pose.ahead = 0.1 + 0.05 * pain
      pose.jaw = 0.3 + 0.7 * pain
      break
    }
    case 'foeDead':
      pose.hurt = elapsed < 70
      pose.turn = LYING.turn
      pose.side = LYING.side
      pose.lift = LYING.lift
      pose.stretch = [...LYING.stretch]
      pose.jaw = 0.5
      pose.dead = true
      pose.solid = 1 - clamp01((elapsed - 60) / 620)
      break
  }
  return pose
}

/** Strzał Papuga: w tej chwili etapu krzemień krzesze ogień. */
export const SHOT = { fires: 130 } as const

/** Położenie pięści od środka dolnej krawędzi ekranu (w jednostkach rysunku) i pochylenie ostrza. */
export interface BladePose {
  x: number
  y: number
  turn: number
  /** Pochylenie w głąb ekranu, gdy Papug celuje; bez tego broń stoi prawie pionowo. */
  lean?: number
}

/** Tak wysoko pięść czeka na cios: nad panelem walki, żeby było ją widać. */
const REST_Y = 47

/** Kolejne chwile cięcia: zamach, przejście przez środek i koniec ruchu. */
const SLASH: readonly (readonly [number, BladePose])[] = [
  [0, { x: -66, y: REST_Y, turn: -0.3 }],
  [0.42, { x: -86, y: 54, turn: 0.62 }],
  [0.72, { x: -34, y: 54, turn: -0.6 }],
  [1, { x: 16, y: 46, turn: -1.4 }],
  [1.35, { x: 22, y: 26, turn: -1.7 }],
]

function slashAt(t: number): BladePose {
  const next = SLASH.findIndex(([at]) => at >= t)
  if (next <= 0) return next === 0 ? SLASH[0][1] : SLASH[SLASH.length - 1][1]
  const [from, a] = SLASH[next - 1]
  const [to, b] = SLASH[next]
  const s = next === 1 ? smooth(t / to) : (t - from) / (to - from)
  return { x: mix(a.x, b.x, s), y: mix(a.y, b.y, s), turn: mix(a.turn, b.turn, s) }
}

/** Chwila cięcia: 0 to początek zamachu, 1 – trafienie. Druga szabla tnie z opóźnieniem `delay`. */
function slashClock(phase: Phase, elapsed: number, delay: number): number {
  const hit = phase.name === 'playerHit' ? 1 : phase.name === 'playerStrike' ? 0 : -Infinity
  return hit + elapsed / DURATION.playerStrike - delay
}
/** O tyle druga szabla spóźnia się za pierwszą. */
export const SECOND_CUT = 0.42

/** Dokąd zmierza ręka z bronią; `quick` – ruch dokładny, bez wygładzania. */
export function bladeTarget(phase: Phase, elapsed: number, time: number, reach: number, delay = 0): BladePose & { quick: boolean } {
  const rest = { x: -reach + 7, y: REST_Y + Math.sin(time * 1.9) * 0.8, turn: -0.3 + Math.sin(time * 1.3) * 0.02 }
  const calm = (pose: Partial<BladePose> = {}) => ({ ...rest, ...pose, quick: false })
  const cut = slashClock(phase, elapsed, delay)
  if (cut >= 0 && cut < 1.35) return { ...slashAt(cut), quick: true }
  switch (phase.name) {
    case 'event':
      return calm(elapsed < 760 ? { y: -70 } : {})
    case 'dodgeResult':
      return calm(phase.outcome === 'dodged' ? {} : { x: -reach - 4, y: 26, turn: 0 })
    case 'playerRolling':
      return calm({ y: 52, turn: -0.12 + Math.sin(time * 26) * 0.03 })
    case 'aim':
      // Lufa kładzie się w głąb ekranu, na nogę potwora.
      return calm({ x: -reach * 0.42, y: 38, turn: -0.2, lean: -1.12 })
    case 'shot': {
      const since = elapsed - SHOT.fires
      const kick = since < 0 ? 0 : Math.exp(-since / 130)
      if (since > 620) return calm()
      return { x: -reach * 0.42 - kick * 9, y: 38 + kick * 16, turn: -0.2 + kick * 0.3, lean: -1.12 + kick * 0.5, quick: since >= 0 && since < 160 }
    }
    case 'ignite': {
      const aims = smooth((elapsed - 120) / 380) * (1 - smooth((elapsed - 1450) / 350))
      return calm({ x: -reach + 7 + aims * (reach * 0.55), y: REST_Y + aims * 8, turn: -0.3 - aims * 0.25, lean: LEAN - aims * 0.5 })
    }
    case 'glow':
      // Broń opada, żeby zrobić miejsce dłoni z blaskiem.
      return calm({ x: -reach - 6, y: -72, turn: 0.2 })
    case 'foeRolling':
    case 'foeStrike':
      return calm({ x: -reach + 12, y: 50, turn: -0.85 })
    case 'foeHit':
      return calm(phase.face > 0 && elapsed < 380 ? { x: -reach - 10, y: 18, turn: 0.25 } : {})
    default:
      return calm()
  }
}

/** Tyle części zamachu trwa smuga i na tyle kawałków ją dzielimy. */
const TRAIL = 0.46
const TRAIL_PARTS = 26

/** Ekran odbity w lustrze: to samo, co lewa ręka, robi na nim prawa. */
export const mirrorOf = (buffer: PixelBuffer): Screen => ({
  minX: 0,
  maxX: buffer.width,
  minY: 0,
  maxY: buffer.height,
  width: buffer.width,
  height: buffer.height,
  set: (x, y, color) => buffer.set(buffer.width - 1 - x, y, color),
})
type Screen = Surface & { width: number; height: number }

/** Ręka z bronią, a za ostrzem smuga powietrza. Światło pada z prawej, więc w lustrze (`second`) z lewej. */
export function drawBlade(buffer: Screen, outfit: Outfit, blade: Blade, pose: BladePose, phase: Phase, elapsed: number, scale: number, light: number, second = false): void {
  const midX = buffer.width / 2
  const { height } = buffer
  const [rootAt, tipAt] = BLADE_SPAN[blade]
  const sun = [second ? -0.74 : 0.74, 0.5, 0.42] as const
  drawWeaponHand(buffer, { x: midX + pose.x * scale, y: height - pose.y * scale, scale, seed: 37, turn: pose.turn, light, sun }, outfit, blade, pose.lean)
  if (phase.name === 'shot' && !second) {
    // Z lufy bucha ogień, a za nim wali siwy dym.
    const since = elapsed - SHOT.fires
    const [x, y, z] = bladePoint(pose.turn, rootAt, pose.lean)
    const [mx, my] = seenAt([pose.x + x, pose.y + y, z])
    const at = [midX + mx * scale, height - my * scale] as const
    if (since > 0 && since < 110) drawSparkle(buffer, at[0], at[1], scale * 9 * (1 - since / 150))
    drawBurst(buffer, at[0], at[1], since / 300, 231, { count: 90, reach: 46 * scale, fall: 0, colors: [C.white, C.yellow, C.orange, C.red], size: scale * 2 })
    drawBurst(buffer, at[0], at[1] - 6 * scale, since / 900, 232, { count: 120, reach: 52 * scale, fall: -26 * scale, colors: DUST, size: scale * 2.6 })
  }
  const now = slashClock(phase, elapsed, second ? SECOND_CUT : 0)
  if (now <= 0.44 || now >= 1.6) return

  // Sierp, który ostrze zostawia w powietrzu: gruby przy nim, a dalej coraz cieńszy.
  const last = Math.min(now, 1.12)
  const fade = 1 - clamp01((now - 1.05) / 0.5)
  const edges = Array.from({ length: TRAIL_PARTS + 1 }, (_, i) => {
    const age = i / TRAIL_PARTS
    const past = slashAt(Math.max(0.44, last - age * TRAIL))
    const reach = (r: number): [number, number] => {
      const [x, y, z] = bladePoint(past.turn, r)
      return seenAt([past.x + x, past.y + y, z])
    }
    return { age, tip: reach(tipAt), root: reach(rootAt + (tipAt - rootAt - 1) * age ** 0.7) }
  })
  for (let i = 0; i < TRAIL_PARTS; i++) {
    const { age, tip, root } = edges[i]
    const next = edges[i + 1]
    if (Math.hypot(tip[0] - next.tip[0], tip[1] - next.tip[1]) < 0.2) continue
    // Smuga rozprasza się na grube ziarna, jak resztka sprayu.
    const thick = 0.72 * (1 - age) ** 1.7 * fade
    const b = new Brush(buffer, { x: midX, y: height, scale, seed: 40 + i, visible: (x, y) => hash2(Math.floor(x / 3), Math.floor(y / 3)) < thick })
    b.poly([root, tip, next.tip, next.root], STREAM, 0, 0.1)
  }
}

const STREAM: Ink = { ramp: tones(4, '#5f7aa6', '#a9bfdc', '#eaf2ff'), glows: true, grain: 1.2 }

const WOUND: Ink = { ramp: tones(6, '#5a0b14', '#b81f28', '#ff6a55'), glows: true, grain: 0.8 }
const WOUND_RIM: Ink = { ramp: tones(2, '#2c040a', '#3c070e'), glows: true }

/** Rany na całym ekranie po celnym ciosie potwora. */
export function drawClaws(buffer: PixelBuffer, elapsed: number, face: number, scale: number): void {
  const drawn = clamp01(elapsed / 150)
  const fade = 1 - clamp01((elapsed - 420) / 480)
  if (fade <= 0) return
  const b = new Brush(buffer, { x: buffer.width / 2, y: buffer.height * 0.42, scale, seed: 61, solid: fade })
  const marks = 2 + face
  for (let i = 0; i < marks; i++) {
    const off = (i - (marks - 1) / 2) * 15
    const long = 34 - Math.abs(off) * 0.28
    // Każde rozcięcie to łuk: najgrubszy w środku, cienki na końcach.
    const point = (t: number): [number, number] => [38 + off * 0.72 - t * 76, long - t * long * 2 - off * 0.6 + Math.sin(t * Math.PI) * 9]
    const steps = 14
    const wide = (t: number) => 0.2 + Math.sin(t * Math.PI) * 2.1
    // Najpierw cały ciemny brzeg, a potem środek, żeby rozcięcie było jedną linią.
    for (const [ink, rim] of [[WOUND_RIM, 0.55], [WOUND, 0]] as const) {
      for (let s = 0; s < steps; s++) {
        const from = s / steps
        if (from > drawn) break
        const to = Math.min(drawn, (s + 1) / steps)
        b.line(...point(from), ...point(to), wide(from) + rim, wide(to) + rim, ink, 0.4)
      }
    }
  }
}

export const BLOOD = [C.red, C.rose, C.red, tones(2, '#7c1620', '#7c1620')[0]] as const
/** Odłamki kości i rdzy lecące ze szkieletów. */
export const SPLINTERS = tones(4, '#efe4c6', '#b9a888', '#6d6250', '#5b4a3f')
export const DUST = [C.greyMid, C.greyDark, C.grey, C.brownDark, C.purple] as const

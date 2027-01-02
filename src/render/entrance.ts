import type { MonsterKind, Phase } from '../game/types.ts'
import { smooth } from './camera.ts'
import type { FoeStance } from './combat.ts'

// Wejścia: pierwsze spotkanie z każdym potworem to krótka scena. Każdy pokazuje się po swojemu,
// a głowa gracza idzie za nim. Dopiero po niej zaczyna się walka.

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const arc = (t: number): number => Math.sin(clamp01(t) * Math.PI)
/** Jak daleko jest między dwiema chwilami: 0–1, łagodnie. */
const seg = (now: number, from: number, to: number): number => smooth((now - from) / (to - from))
const line = (now: number, from: number, to: number): number => clamp01((now - from) / (to - from))
/** Wstrząs, który gaśnie od chwili `at`. */
const jolt = (now: number, at: number, long = 160): number => (now < at ? 0 : Math.exp(-(now - at) / long))

/**
 * Pierwsze wejście Zebera, w ms: wisi pod stropem, nachyla się, skrzeczy w twarz, znika,
 * rzuca się na prawą ścianę, na lewą, przebiega po suficie, spada i staje do walki.
 */
export const DEBUT = { hangs: 500, leans: 1150, shrieks: 2000, gone: 2950, right: 3250, left: 4300, roof: 5250, lands: 5950, rears: 6500, ends: 7500 } as const

/** Czy to pierwsze spotkanie i z kim; null, gdy potwór już się graczowi pokazał. */
export const debutKind = (phase: Phase, kind: MonsterKind | undefined): MonsterKind | null => (phase.name === 'event' && phase.event === 'monster' && phase.meeting === 'first' && kind ? kind : null)
/** Czy trwa długie, pierwsze wejście bossa. */
export const isBossDebut = (phase: Phase): boolean => phase.name === 'event' && !!phase.boss && phase.meeting === 'first'

export interface Debut {
  stance: Partial<FoeStance>
  /** Ile z kości leży jeszcze luzem na ziemi: 0 – stoi cały. */
  scattered: number
  /** Kłęby kurzu, dymu albo płomieni: od kiedy i jakie. */
  puffs: readonly { at: number; kind: 'dust' | 'smoke' | 'fire' | 'water' }[]
}

export function debutOf(kind: MonsterKind, t: number): Debut {
  const out: Debut = { stance: {}, scattered: 0, puffs: [] }
  /** Na koniec każdy ryczy graczowi w twarz. */
  const roar = seg(t, 2250, 2450) * (1 - seg(t, 3050, 3350))
  switch (kind) {
    case 'rat': {
      // Przemyka pod ścianą, wbiega na mur i skacze z niego na gracza.
      const runs = line(t, 420, 950)
      const climbs = seg(t, 950, 1350)
      const leaps = line(t, 1420, 1680)
      const home = seg(t, 1800, 2150)
      out.stance = {
        eyesOnly: t < 420,
        side: mix(mix(mix(-0.34, 0.33, runs), 0.02, leaps), 0, home),
        ahead: mix(mix(0.24, -0.11, leaps * leaps), 0.1, home),
        lift: mix(0.3 * climbs, 0.09, leaps) * (1 - home) + Math.abs(Math.sin(t * 0.03)) * 0.02 * (runs > 0 && runs < 1 ? 1 : 0) + arc(home) * 0.05,
        turn: mix(mix(0, -1.45, climbs), 0, leaps),
        jaw: leaps > 0 && home < 0.5 ? 1 : 0.3 + roar * (0.6 + Math.sin(t * 0.06) * 0.1),
        swipe: leaps > 0 ? 0.6 * (1 - home) : 0.45 * roar,
        stretch: [1 - roar * 0.06, 1 + roar * 0.12],
      }
      out.puffs = [{ at: 1350, kind: 'dust' }]
      break
    }
    case 'keeper': {
      // Kości leżą na posadzce, aż nagle zlatują się w całość.
      const whole = seg(t, 700, 1900)
      out.scattered = 1 - whole
      out.stance = { jaw: 0.2 + roar * 0.8 + (t > 1900 && t < 2200 ? Math.abs(Math.sin(t * 0.05)) * 0.5 : 0), swipe: 0.5 * roar, turn: Math.sin(t * 0.04) * 0.12 * jolt(t, 1900, 200), dead: t < 1500, ahead: 0.17 - roar * 0.08 }
      break
    }
    case 'swordsman': {
      // Stoi tyłem. Odwraca się powoli, a potem tnie powietrze tuż przed twarzą.
      const turns = seg(t, 900, 1900)
      const cut = line(t, 2250, 2420)
      out.stance = { spin: Math.PI * (1 - turns), eyesOnly: false, ahead: 0.24 - turns * 0.05 - arc(line(t, 2150, 2900)) * 0.16, swipe: seg(t, 1850, 2150) * 0.5 + cut * 0.5 * (1 - seg(t, 2700, 3000)) - 0.5 * seg(t, 2700, 3000), jaw: 0.1 + roar * 0.7, lift: 0 }
      break
    }
    case 'axeman': {
      // Spada ze stropu z takim hukiem, że drży cała komnata, i prostuje się z przysiadu.
      const falls = line(t, 650, 900)
      const rises = seg(t, 1450, 2150)
      const squat = (1 - rises) * (falls < 1 ? 0 : 1)
      out.stance = { lift: 0.8 * (1 - falls * falls), stretch: [1 + squat * 0.16, 1 - squat * 0.3], ahead: 0.19 - roar * 0.1, jaw: 0.15 + roar * 0.85, swipe: 0.5 * seg(t, 1900, 2300) * (1 - seg(t, 3000, 3350)), solid: t < 600 ? 0 : 1 }
      out.puffs = [{ at: 890, kind: 'dust' }]
      break
    }
    case 'bies': {
      // Wisi głową w dół pod stropem i chichocze, a potem fika kozła i doskakuje.
      const drops = line(t, 1250, 1650)
      const hops = line(t, 1750, 2350)
      out.stance = { lift: 0.84 * (1 - drops * drops) + Math.abs(Math.sin(hops * Math.PI * 2)) * 0.08, turn: Math.PI * (1 - drops) * (1 + drops * 2) + Math.sin(t * 0.008) * 0.12 * (1 - drops), side: Math.sin(hops * Math.PI * 2) * 0.16, ahead: mix(0.2, 0.06, arc(line(t, 2200, 3000))), jaw: drops < 0.1 ? 0.3 + Math.abs(Math.sin(t * 0.017)) * 0.6 : roar, swipe: 0.55 * roar, eyesOnly: t < 400 }
      out.puffs = [{ at: 1640, kind: 'fire' }]
      break
    }
    case 'licho': {
      // Pojawia się i znika: daleko po lewej, po prawej, a potem tuż przed oczami.
      const spot = t < 700 ? 0 : t < 1250 ? 1 : t < 1850 ? 2 : 3
      const since = t - [200, 760, 1400, 1950][spot]
      const near = spot === 2
      out.stance = { side: [-0.27, 0.27, 0, 0][spot], ahead: near ? -0.1 : spot === 3 ? 0.17 - roar * 0.06 : 0.27, lift: near ? 0.02 : 0, jaw: near ? 1 : 0.2 + roar * 0.8, swipe: near ? 0.5 : 0.4 * roar, solid: spot < 3 ? arc((since + 60) / (near ? 460 : 420)) * (near ? 1 : 0.55) : seg(since, 0, 260), turn: near ? Math.sin(t * 0.05) * 0.08 : 0 }
      out.puffs = [{ at: 1250, kind: 'smoke' }, { at: 1900, kind: 'smoke' }]
      break
    }
    case 'wapierz': {
      // Spływa spod stropu w kłębach dymu, rozkłada płaszcz i w jednej chwili jest przy gardle.
      const sinks = seg(t, 350, 1750)
      const rush = line(t, 2150, 2300) * (1 - seg(t, 2750, 3100))
      out.stance = { lift: mix(0.72, 0.055, sinks) + Math.sin(t * 0.003) * 0.01, ahead: mix(0.24, -0.06, rush * rush), jaw: rush > 0.2 ? 1 : 0.1, swipe: 0.5 * seg(t, 1500, 1900) + 0.1 * rush, eyesOnly: t < 650, spin: Math.PI * 2 * (1 - sinks), solid: 1 }
      out.puffs = [{ at: 120, kind: 'smoke' }, { at: 2130, kind: 'smoke' }]
      break
    }
    case 'utopiec': {
      // Nad wodą widać same ślepia. Krążą, nikną pod powierzchnią, a potem wszystko wybucha tuż przed graczem.
      const swims = seg(t, 200, 1150)
      const dives = seg(t, 1150, 1400)
      const bursts = line(t, 1700, 1860)
      const settles = seg(t, 2000, 2250)
      out.stance = {
        lift: -0.42 * (t < 1700 ? mix(0.86, 0.72, seg(t, 150, 500)) + dives * 0.4 : mix(1.1, -0.16, bursts) + settles * 0.4),
        side: t < 1700 ? Math.sin(swims * Math.PI * 1.5) * 0.17 : 0,
        ahead: t < 1700 ? 0.2 - arc(swims) * 0.06 : mix(0.06, 0.16, settles) - roar * 0.08,
        eyesOnly: t < 620,
        jaw: bursts > 0 && settles < 1 ? 1 : 0.1 + roar * 0.9,
        swipe: bursts > 0 ? 0.5 * (1 - settles) + 0.45 * roar : 0,
        stretch: [1, 1 + arc(line(t, 1700, 2100)) * 0.1],
      }
      out.puffs = [{ at: 1180, kind: 'water' }, { at: 1700, kind: 'water' }, { at: 1790, kind: 'water' }]
      break
    }
    case 'zeber': {
      const low = seg(t, DEBUT.lands, DEBUT.lands + 120) * (1 - seg(t, DEBUT.rears - 150, DEBUT.rears + 350))
      const rears = seg(t, DEBUT.rears, DEBUT.rears + 400)
      out.stance = {
        eyesOnly: t < DEBUT.leans,
        solid: overheadAt(t).near > 0.04 || (t > DEBUT.gone - 120 && t < DEBUT.gone + 180) ? 0 : 1,
        ahead: 0.21,
        side: 0,
        lift: 0,
        turn: 0,
        stretch: [1 + low * 0.14, 1 - low * 0.3],
        flare: t < DEBUT.lands ? 0 : mix(0.35, 1, rears),
        jaw: t < DEBUT.gone ? 0.2 : t < DEBUT.lands ? 0.7 + Math.sin(t * 0.05) * 0.3 : mix(0.4, 0.85 + Math.sin(t * 0.07) * 0.15, rears),
        rage: 1 - rears * 0.6,
      }
      out.puffs = [{ at: DEBUT.right + 130, kind: 'dust' }, { at: DEBUT.left + 160, kind: 'dust' }, { at: DEBUT.lands, kind: 'dust' }]
      break
    }
  }
  return out
}

/** Łeb Zebera zwieszony ze stropu przed oczami gracza: jak nisko (0–1) i jak rozwarty dziób. */
export function overheadAt(t: number): { near: number; jaw: number } {
  const leans = seg(t, DEBUT.leans, DEBUT.shrieks - 100) * 0.66
  const bites = 0.3 * seg(t, DEBUT.shrieks, DEBUT.shrieks + 90)
  const back = line(t, DEBUT.gone - 170, DEBUT.gone)
  return { near: (leans + bites) * (1 - back * back), jaw: t < DEBUT.shrieks ? 0.06 + 0.1 * seg(t, DEBUT.leans + 500, DEBUT.shrieks) : 0.86 + Math.sin(t * 0.06) * 0.14 }
}

/** Którędy Zeber obiega komnatę podczas pierwszego wejścia (kąt na obwodzie, patrz `onRing`). */
export const debutRing = (t: number): number => (t < DEBUT.right ? Math.PI : t < DEBUT.left ? Math.PI / 2 : t < DEBUT.roof ? -Math.PI / 2 : t < DEBUT.lands - 130 ? Math.PI : 0)

/** Chwile, w których pazury ryją mur, i strona, po której są ślady: 1 – prawa. */
export const SCARS: readonly { at: number; side: 1 | -1; along: number; h: number }[] = [
  { at: DEBUT.right + 260, side: 1, along: 0.12, h: 0.3 },
  { at: DEBUT.right + 560, side: 1, along: 0.26, h: 0.42 },
  { at: DEBUT.right + 820, side: 1, along: -0.02, h: 0.36 },
  { at: DEBUT.left + 290, side: -1, along: 0.14, h: 0.4 },
  { at: DEBUT.left + 560, side: -1, along: 0.28, h: 0.28 },
  { at: DEBUT.left + 800, side: -1, along: 0, h: 0.34 },
]

/** Co w tej chwili robi głowa gracza: obrót i pochylenie (w dół dodatnie), przechył, zbliżenie i wstrząs 0–1. */
export interface Look {
  yaw: number
  tilt: number
  roll: number
  zoom: number
  shake: number
  back: number
}

export function debutLook(kind: MonsterKind, t: number): Look {
  if (kind === 'zeber') {
    const up = seg(t, 250, 1000) * (1 - seg(t, DEBUT.gone, DEBUT.gone + 300))
    const right = seg(t, DEBUT.right - 60, DEBUT.right + 190) * (1 - seg(t, DEBUT.left - 40, DEBUT.left + 210))
    const left = seg(t, DEBUT.left - 40, DEBUT.left + 210) * (1 - seg(t, DEBUT.roof, DEBUT.roof + 300))
    const roof = seg(t, DEBUT.roof, DEBUT.roof + 250) * (1 - seg(t, DEBUT.lands - 120, DEBUT.lands + 60))
    const shriek = seg(t, DEBUT.shrieks, DEBUT.shrieks + 60) * (1 - seg(t, DEBUT.gone - 200, DEBUT.gone))
    return {
      yaw: 0.62 * right - 0.62 * left,
      tilt: -0.3 * up - 0.34 * roof - 0.12 * (right + left) + 0.05 * jolt(t, DEBUT.lands, 260),
      roll: 0.1 * right - 0.1 * left,
      zoom: 1 + 0.1 * seg(t, DEBUT.leans, DEBUT.shrieks) * (1 - seg(t, DEBUT.gone - 100, DEBUT.gone)) + 0.2 * seg(t, DEBUT.rears + 100, DEBUT.rears + 330) * (1 - seg(t, DEBUT.ends - 250, DEBUT.ends)),
      shake: Math.max(shriek, 0.7 * jolt(t, DEBUT.right + 130, 190), 0.7 * jolt(t, DEBUT.left + 160, 190), 1.2 * jolt(t, DEBUT.lands, 260), 0.45 * seg(t, DEBUT.rears, DEBUT.rears + 200) * (1 - seg(t, DEBUT.ends - 400, DEBUT.ends - 100))),
      back: shriek,
    }
  }
  const { side = 0, ahead = 0.1, lift = 0 } = debutOf(kind, t).stance
  // Oczy gonią potwora z lekkim opóźnieniem, a na jego ryk kamera gwałtownie się zbliża.
  const follow = 1 - seg(t, 2900, 3300)
  const far = 0.34 + Math.max(0, ahead)
  const crash = seg(t, 2230, 2380) * (1 - seg(t, 2950, 3350))
  const shocks: Record<Exclude<MonsterKind, 'zeber'>, number> = {
    rat: jolt(t, 1620, 200),
    keeper: 0.5 * jolt(t, 1880, 160),
    swordsman: 0.6 * jolt(t, 2400, 150),
    axeman: 1.3 * jolt(t, 890, 280),
    bies: 0.8 * jolt(t, 1640, 200),
    licho: jolt(t, 1380, 260),
    wapierz: 0.9 * jolt(t, 2280, 260),
    utopiec: 1.1 * jolt(t, 1710, 260),
  }
  const floor = kind === 'keeper' ? 0.2 * (1 - seg(t, 1100, 1900)) : 0
  return {
    yaw: Math.atan2(side, far) * 0.75 * follow,
    // Wysokim potworom obiektyw patrzy w pysk, a nie w brzuch.
    tilt: (-Math.min(0.42, (lift * 0.52) / far) + floor) * follow - crash * (kind === 'rat' ? 0 : 0.11) - (kind === 'licho' ? 0.2 * seg(t, 1250, 1400) * (1 - seg(t, 1850, 1950)) : 0) - (kind === 'wapierz' ? 0.1 * crash : 0) + (kind === 'utopiec' ? 0.16 * (1 - seg(t, 1680, 1800)) : 0),
    roll: side * 0.25 * follow,
    zoom: 1 + 0.34 * crash,
    shake: Math.max(shocks[kind], 0.35 * crash),
    back: kind === 'rat' ? jolt(t, 1600, 300) : kind === 'licho' ? jolt(t, 1400, 350) : kind === 'wapierz' ? jolt(t, 2250, 400) : kind === 'utopiec' ? jolt(t, 1700, 400) : 0,
  }
}

import { HEROES } from '../game/reducer.ts'
import type { HeroKind, Phase, Player } from '../game/types.ts'
import { drawBurst } from './effects.ts'
import { drawFigure } from './figures.ts'
import { dye, dyeOf, flat, FRINGE, glow, Model, type Dye, type RenderOptions, type Vec } from './model.ts'
import { ParadeView } from './parade.ts'
import { blend, dim, pack, PLAYER_LOOKS, sheer, tones, type Color } from './palette.ts'
import { hash2, PixelBuffer, wave } from './spray.ts'

// Wybór postaci: na omszałej ziemi lochu, w smudze światła, leży kukła z worka i siana. Wstępuje w nią duch,
// worek się unosi, a nad nim krążą bez ciężaru postacie. Wybrana wchodzi w worek, na niego spada następny,
// a gdy wszyscy wybiorą, worki zamieniają się w postacie. Miejsca liczą się w jednostkach modelu:
// w prawo od środka ekranu i w górę od ziemi.

export type RitePhase = Extract<Phase, { name: 'sack' | 'heroes' | 'possess' | 'world' | 'rouse' | 'parade' | 'wake' }>

/** Kolejne chwile, w ms od początku etapu. */
export const RITE = {
  /** Pierwszy worek: spada z góry na ziemię, duch nadlatuje i w niego wchodzi, worek się unosi, a z niego wychodzą postacie. */
  slips: 420,
  thuds: 900,
  ghost: 1600,
  enters: 3200,
  lifts: 3350,
  emerge: 3850,
  /** Następne worki: uderzenie o stos. */
  lands: 400,
  /** Wybrana postać znika w worku, a ten opada na stos. */
  merges: 750,
  sinks: 1050,
  /** Worki rozchodzą się, pękają, a na koniec zapada mrok. */
  parts: 250,
  bursts: 1900,
  dusk: 3100,
} as const

/**
 * Środek leżącego worka: pierwszy na ziemi, a drugi na nim. Gdy graczy jest więcej, pierwsze worki (dwa, od pięciu graczy
 * cztery, a od siedmiu sześć) odsuwają się na boki, a stos z pozostałych leży pośrodku. `lands` – wysokość, na której worek spada na środek.
 */
const ASIDE = 92
function restOf(index: number, players: number): { side: number; y: number; lands: number } {
  const aside = players > 6 ? 6 : players > 4 ? 4 : players > 2 ? 2 : 0
  if (index < aside) return { side: index % 2 ? ASIDE : -ASIDE, y: 10 + 17 * Math.floor(index / 2), lands: 10 }
  const y = index > aside ? 27 : 10
  return { side: 0, y, lands: y }
}
/** Odstęp między postaciami, które wyszły z worków. */
const gapOf = (count: number): number => Math.min(84, 270 / Math.max(1, count - 1))

/** Miejsce na opis nad postacią i na klawisze pod workiem, w pikselach gry. */
const TEXT = 61
const FOOT = 17
/** Tyle jednostek ma cała scena od ziemi po rogi Szamanki. */
const TALL = 154
/** Środek unoszącej się postaci i połowa jej wzrostu. */
const FLOAT = 96
const HALF = 41
/** Odległość oka od postaci: im mniej, tym silniejsza perspektywa. */
const AWAY = 320

export interface RiteLayout {
  /** Piksele na jednostkę modelu. */
  scale: number
  /** Środek ekranu i wysokość, na której leży worek. */
  center: number
  ground: number
  /** Jak daleko na boki krążą postacie, w pikselach. */
  reach: number
  /** Górna krawędź postaci: nad nią jest opis. */
  top: number
}

export function riteLayout(width: number, height: number): RiteLayout {
  const scale = Math.min((height - TEXT - FOOT) / TALL, width / 330)
  const ground = Math.round(height - FOOT - 9 * scale)
  return { scale, center: Math.round(width / 2), ground, reach: 118 * scale, top: Math.round(ground - (TALL - 9) * scale) }
}

/** Gdzie na kole stoi postać: 0 – nad workiem, 1 – po prawej, −1 – po lewej, null – z tyłu, zasłonięta. */
export const slotOf = (hero: HeroKind, choice: HeroKind): -1 | 0 | 1 | null => {
  const ahead = (HEROES.indexOf(hero) - HEROES.indexOf(choice) + HEROES.length) % HEROES.length
  return ahead === 0 ? 0 : ahead === 1 ? 1 : ahead === HEROES.length - 1 ? -1 : null
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const smooth = (t: number): number => {
  const c = clamp01(t)
  return c * c * (3 - 2 * c)
}
const toneOf = (ramp: readonly Color[], level: number): Color => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(level * ramp.length)))]

/** Gładki szum 0–1. */
function noise(x: number, y: number, seed: number): number {
  const [u, v] = [Math.floor(x), Math.floor(y)]
  const [fx, fy] = [smooth(x - u), smooth(y - v)]
  const at = (i: number, j: number) => hash2(u + i + 4000, (v + j) * 13 + seed)
  return mix(mix(at(0, 0), at(1, 0), fx), mix(at(0, 1), at(1, 1), fx), fy)
}

const BLACK = pack('#000000')
const MOSS = tones(9, '#040507', '#0a1010', '#13201a', '#213620', '#38542a', '#5c7c36', '#93a94c')
const DIRT = tones(8, '#050407', '#0f0b10', '#1d151a', '#33252a', '#4f3b36', '#735a48')
const WALL = tones(8, '#030305', '#08080e', '#101019', '#1b1b28', '#2b2a38', '#45424c')
const BEAM = pack('#e4e2b0')
const GLOOM = pack('#5d86a0')
const MOTE = pack('#f6efc4')
const DUST = ['#8a7652', '#5f4f3a', '#3c3229'].map(pack)
const STRAW_BITS = ['#ffe9a0', '#d9ac4c', '#8f6a2c'].map(pack)

const BURLAP = dye('#c7a06a', '#8b683f', '#4b3524')
const BURLAP_DARK = dye('#a07c50', '#6c4e32', '#3a281e')
const STRAW = dye('#f2d27a', '#c2953f', '#76541f')
const STITCH = flat('#2a1b18')
const SPIRIT = dye('#f2feff', '#b0dfe8', '#639bb0')
const HOLLOW = flat('#16303e')
const PALE_EYES = glow('#bff4ff')

/** Światło pada z góry, przez dziurę w sklepieniu. */
const SUN: Vec = [0.18, 0.86, 0.48]

interface SackPose {
  x: number
  y: number
  /** 0 – leży, 1 – stoi głową w górę. */
  upright: number
  /** 0–1: jak bardzo zwisają kończyny. */
  limp: number
  tilt: number
  /** Kolor oczu; null – jeszcze zaszyte. */
  eyes: Dye | null
  solid: number
}

/** Kukła z worków wypchana sianem; leży wzdłuż osi x, głową w lewo i twarzą do widza. */
function buildSack(m: Model, limp: number, eyes: Dye | null, rope: Dye, seed: number): void {
  const down = -limp * 11
  const straw = (at: Vec, way: Vec, count: number, long: number) => {
    for (let i = 0; i < count; i++) {
      const [a, b] = [hash2(i, seed + 300) - 0.5, hash2(i, seed + 310) - 0.5]
      const far = long * (0.6 + hash2(i, seed + 320) * 0.6)
      m.tube([at, [at[0] + way[0] * far + a * 7, at[1] + way[1] * far + b * 9, at[2] + way[2] * far + a * 4]], [0.7, 0.35], STRAW, { sides: 3 })
    }
  }
  // Nogi i ręce: rękawy związane sznurem, z których sterczy siano.
  for (const side of [-1, 1]) {
    const foot: Vec = [40, -4 + down * 0.8 + side * 1.5, side * 7]
    m.tube([[18, -1, side * 5], [30, -2 + down * 0.35, side * 6.5], foot], [6.6, 5.6, 4.4], side < 0 ? BURLAP_DARK : BURLAP, { sides: 7 })
    straw(foot, [1, -limp * 0.6, 0], 6, 8)
    m.tube([[36, -3 + down * 0.6 + side * 1.4, side * 6.8], [37.6, -3.2 + down * 0.68 + side * 1.4, side * 6.9]], [5.5], rope, { sides: 7 })
    const hand: Vec = [side < 0 ? -6 : 2, -5 + down + (side < 0 ? 8 : 0) * (1 - limp), side * 17]
    m.tube([[-15, 2, side * 8], [-8, 1 + down * 0.4, side * 14], hand], [5, 4.6, 3.8], side < 0 ? BURLAP_DARK : BURLAP, { sides: 7 })
    straw(hand, [0.7, -0.3 - limp * 0.7, side * 0.3], 5, 7)
  }
  // Tułów: pękaty worek z łatą i szwem.
  m.tube([[-23, 0, 0], [-18, 0.4, 0], [-6, 0.5, 0], [8, 0, 0], [19, -0.6, 0], [23, -0.6, 0]], [6, 10.5, 12.5, 13, 10.5, 6], BURLAP, { sides: 9 })
  m.patch([[1, -4, 13.2], [11, -5, 12.9], [12, 4, 12.4], [2, 5, 12.6]], BURLAP_DARK)
  for (let i = 0; i < 4; i++) m.tube([[2 + i * 3, 4.2 + (i % 2), 13.2], [2.6 + i * 3, 7 + (i % 2), 11.8]], [0.45], STITCH, { sides: 3 })
  m.tube([[-13, -7.5, 9.6], [-9, -3, 12.4], [-10, 3, 12.6], [-14, 7, 9.8]], [0.5], STITCH, { sides: 3 })
  straw([-12, 9, 6], [-0.1, 0.9, 0.5], 5, 6)
  // Szyja związana sznurem w kolorze gracza, a za nią głowa.
  m.tube([[-26, 0.4, 0], [-22.5, 0.4, 0]], [6.4], rope, { sides: 8 })
  m.tube([[-24, -4, 5], [-21, -9, 8 - limp], [-20, -14, 7]], [1.1, 0.8], rope, { sides: 4 })
  m.tube([[-26, 0.4, 0], [-30, 0.6, 0], [-37, 1, 0], [-44, 1, 0], [-48, 0.8, 0]], [5.4, 9.6, 11.4, 8.8, 4], BURLAP, { sides: 9 })
  straw([-47, 1, 0], [-1, 0.25, 0.1], 9, 8)
  // Oczy: krzyżyki z nici, a gdy ktoś jest w środku, żar. Głowa leży, więc oczy są jedno nad drugim.
  for (const up of [-3.6, 4.6]) {
    if (eyes) {
      m.ball([-38, up, 10.6], [2.1, 2, 1.6], eyes, 6)
      continue
    }
    m.tube([[-40, up - 1.9, 10.9], [-36.4, up + 1.9, 10.9]], [0.7], STITCH, { sides: 3 })
    m.tube([[-40, up + 1.9, 10.9], [-36.4, up - 1.9, 10.9]], [0.7], STITCH, { sides: 3 })
  }
  m.tube([[-31.5, -4.5, 9.6], [-30.8, 0.5, 11], [-31.5, 5.5, 9.4]], [0.6], STITCH, { sides: 3 })
}

export interface RiteFrame {
  phase: RitePhase
  players: readonly Player[]
  /** Ms od początku etapu. */
  elapsed: number
  /** Sekundy od wejścia na ekran. */
  time: number
  /** Bez kołysania, dla osób, które ograniczyły ruch w systemie. */
  still: boolean
}

export class RiteView {
  private readonly width: number
  private readonly height: number
  private readonly layout: RiteLayout
  private readonly backdrop: PixelBuffer
  private readonly model = new Model()
  private readonly parade: ParadeView
  /** Obrót koła z postaciami, w radianach: kręci się płynnie za wyborem. */
  private turn = 0
  private last = -1

  constructor(width: number, height: number) {
    this.width = width
    this.height = height
    this.layout = riteLayout(width, height)
    this.backdrop = this.paintBackdrop()
    this.parade = new ParadeView(width, height)
  }

  // ---------- Loch ----------

  private paintBackdrop(): PixelBuffer {
    const { width, height } = this
    const { scale, center, ground } = this.layout
    const out = new PixelBuffer(width, height)
    /** Gdzie ściana styka się z ziemią. */
    const foot = ground - 25 * scale
    const [brickWide, brickTall] = [Math.max(12, 25 * scale), Math.max(6, 12 * scale)]
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const dx = (x - center) / scale
        const grain = hash2((x >> 1) + 900, (y >> 1) + 50) - 0.5
        const rim = foot + (noise(x / 9, 3, 5) - 0.5) * 5 * scale
        let color: Color
        if (y < rim) {
          const row = Math.floor(y / brickTall)
          const across = x / brickWide + (row % 2) * 0.5
          const seam = y % brickTall < 1.2 || (across % 1) * brickWide < 1.2
          const near = 0.1 + Math.exp(-((dx / 105) ** 2)) * (0.36 + (0.42 * y) / height)
          const stone = hash2(Math.floor(across), row + 200)
          const level = 0.05 + near * (0.55 + stone * 0.4) + grain * 0.1
          // Mech spływa po murze od ziemi i zbiera się w spoinach.
          const moss = noise(x / 11, y / 15, 21) + (y / foot) ** 3 * 0.45
          color = moss > 0.92 ? toneOf(MOSS, level * 0.72) : toneOf(WALL, level * (seam ? 0.35 : 1))
        } else {
          const lit = Math.max(0, 1 - Math.hypot(dx / 104, (y - ground) / (32 * scale)))
          const level = 0.15 + lit * 0.74 + Math.exp(-((dx / 170) ** 2)) * 0.15
          const lump = noise(x / 7, y / 3.4, 31) * 0.6 + noise(x / 19, y / 8, 32) * 0.4
          color = lump > 0.42 ? toneOf(MOSS, level * (0.55 + lump * 0.7) + grain * 0.13) : toneOf(DIRT, level * (0.55 + lump) + grain * 0.12)
        }
        // Smuga światła z dziury w sklepieniu, coraz szersza ku ziemi.
        if (y < ground + 6 * scale) {
          const half = mix(20, 62, y / ground) * scale
          const inside = 1 - Math.abs(x - center) / half
          if (inside > 0) {
            const power = smooth(inside * 1.6) * mix(0.19, 0.1, y / ground) * (0.8 + noise(x / 6, 1, 41) * 0.5)
            color = blend(color, sheer(BEAM, Math.max(0, power + grain * 0.05)))
          }
        }
        out.pixels[y * width + x] = color
      }
    }
    // Kępki mchu i trawy na przedzie.
    for (let i = 0; i < width * 1.3; i++) {
      const x = hash2(i, 401) * width
      const y = mix(foot + 2, height + 4, hash2(i, 402) ** 0.8)
      const lit = Math.max(0, 1 - Math.hypot((x - center) / scale / 100, (y - ground) / (30 * scale)))
      const tall = (2 + hash2(i, 403) ** 2 * 7) * scale
      const lean = (hash2(i, 404) - 0.5) * 3
      for (let s = 0; s < tall; s++) out.set(Math.round(x + lean * (s / tall) ** 2), Math.round(y - s), toneOf(MOSS, 0.13 + lit * 0.62 + (s / tall) * (0.08 + lit * 0.3)))
    }
    return out
  }

  // ---------- Klatka ----------

  draw(out: PixelBuffer, frame: RiteFrame): void {
    const { phase, elapsed, still } = frame
    if (phase.name === 'wake') {
      this.drawEyelids(out, elapsed, still)
      return
    }
    if (phase.name === 'parade') {
      this.parade.draw(out, { ...frame, heroes: phase.heroes, joke: phase.joke })
      return
    }
    const time = still ? 0 : frame.time
    const step = this.last < 0 ? 1 : 1 - Math.exp(-Math.min(0.1, Math.max(0, frame.time - this.last)) * 7)
    out.pixels.set(this.backdrop.pixels)
    this.drawMotes(out, time)

    /** Wszyscy już wybrali, więc w każdym worku ktoś jest. */
    const done = phase.name === 'world' || phase.name === 'rouse'
    const taken: readonly HeroKind[] = done ? frame.players.map(({ hero }) => hero) : phase.chosen
    const sacks = done ? taken.length : taken.length + 1
    const poses = Array.from({ length: sacks }, (_, i) => this.poseOf(i, sacks, frame, time))
    poses.forEach((pose, i) => this.drawShadow(out, pose, i))

    if (phase.name !== 'world' && phase.name !== 'rouse') {
      // Koło kręci się krótszą drogą, więc wybrana postać zawsze przylatuje prosto nad worek.
      const goal = (-HEROES.indexOf(phase.choice) * Math.PI * 2) / HEROES.length
      const way = Math.atan2(Math.sin(goal - this.turn), Math.cos(goal - this.turn))
      this.turn += way * (this.last < 0 || still ? 1 : step)
    }
    this.last = frame.time
    this.drawSpirits(out, frame, taken, poses, time)
    poses.forEach((pose, i) => this.drawSack(out, pose, i, time))
    if (phase.name === 'rouse') this.drawAwakened(out, frame, time)
    this.drawEvents(out, frame, poses, time)

    // Scena wyłania się z mroku i w nim znika.
    const dark = phase.name === 'sack' && phase.chosen.length === 0 ? 1 - smooth(elapsed / 800) : phase.name === 'rouse' ? smooth((elapsed - RITE.dusk) / 600) : 0
    if (dark <= 0) return
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const i = y * this.width + x
        const murk = dark * 1.6 - 0.6 + noise(x / 26, y / 18, 71) * 0.6
        if (murk > hash2((x >> 1) + 700, (y >> 1) + 30)) out.pixels[i] = BLACK
        else out.pixels[i] = dim(out.pixels[i], 1 - dark * 0.6)
      }
    }
  }

  /** Jak leży, wisi albo stoi worek numer `index`. */
  private poseOf(index: number, count: number, { phase, elapsed, players }: RiteFrame, time: number): SackPose {
    const { side, y: settled, lands: landed } = restOf(index, players.length)
    const waiting = index === count - 1 && phase.name !== 'world' && phase.name !== 'rouse'
    const rest = waiting ? landed : settled
    const pose: SackPose = { x: index % 2 ? 3 : 0, y: rest, upright: 0, limp: 0, tilt: index % 2 ? 0.06 : -0.03, eyes: glow(PLAYER_LOOKS[index].hex), solid: 1 }
    const active = waiting
    const lift = index === 0 ? 14 : 8
    const hover = (power: number) => {
      pose.y = rest + (lift + Math.sin(time * 1.5) * 1.8) * power
      pose.limp = power
      pose.tilt += Math.sin(time * 1.05) * 0.05 * power
    }
    if (phase.name === 'rouse') {
      // Worki rozchodzą się na boki i stają na nogach.
      const go = smooth((elapsed - RITE.parts) / 1000)
      pose.x = mix(pose.x, (index - (count - 1) / 2) * gapOf(count), go)
      pose.y = mix(rest, 62, go) + Math.sin(time * 1.4 + index * 2) * 1.6 * go
      pose.upright = go
      pose.limp = Math.sin(go * Math.PI) * 0.5
      pose.tilt *= 1 - go
      const shake = clamp01((elapsed - 1200) / 700)
      pose.x += Math.sin(time * 47 + index) * shake * 1.8
      pose.solid = 1 - smooth((elapsed - RITE.bursts) / 260)
      return pose
    }
    if (!active) {
      // Świeżo zajęty worek robi miejsce następnemu.
      const moved = phase.name === 'sack' && index === count - 2 ? smooth(elapsed / RITE.lands) : 1
      pose.x += side * moved
      pose.y = mix(landed, settled, moved) + Math.sin(moved * Math.PI) * (settled - landed) * 0.8
      // Cały stos przysiada, gdy spadnie na niego następny worek.
      if (phase.name === 'sack' && elapsed > RITE.lands) pose.y -= Math.exp(-(elapsed - RITE.lands) / 110) * 3
      return pose
    }
    const haunted = index === 0
    pose.eyes = haunted ? PALE_EYES : null
    if (phase.name === 'sack') {
      if (haunted) {
        const falls = clamp01((elapsed - RITE.slips) / (RITE.thuds - RITE.slips))
        if (falls < 1) {
          // Koziołkuje w smudze światła i wali się na mech.
          pose.y = rest + 210 * (1 - falls ** 2)
          pose.tilt += (1 - falls) * 1.5
          pose.limp = -0.4
        } else {
          // Raz się odbija, a potem już leży.
          const since = elapsed - RITE.thuds
          const bounce = clamp01(since / 260)
          pose.y += Math.sin(bounce * Math.PI) * 7
          pose.tilt += Math.sin(bounce * Math.PI) * 0.1
          pose.limp = -0.4 * (1 - smooth(since / 220))
        }
        const inside = elapsed > RITE.enters
        if (!inside) pose.eyes = null
        if (inside && elapsed < RITE.enters + 500) pose.x += Math.sin(time * 52) * 1.4
        if (elapsed > RITE.lifts) hover(smooth((elapsed - RITE.lifts) / 900))
      } else if (elapsed < RITE.lands) {
        pose.y = rest + 200 * (1 - (elapsed / RITE.lands) ** 2)
        pose.tilt += (1 - elapsed / RITE.lands) * 0.9
        pose.limp = -0.4
      } else hover(smooth((elapsed - RITE.lands - 120) / 480))
    } else if (phase.name === 'heroes') hover(1)
    else {
      const falling = clamp01((elapsed - RITE.sinks) / 200) ** 2
      hover(1 - falling)
      if (elapsed > RITE.merges) {
        pose.eyes = glow(PLAYER_LOOKS[index].hex)
        if (elapsed < RITE.sinks) pose.x += Math.sin(time * 55) * 1.6
      }
    }
    return pose
  }

  /** Punkt sceny na ekranie. */
  private spot(x: number, y: number): [number, number] {
    const { center, ground, scale } = this.layout
    return [center + x * scale, ground - y * scale]
  }

  private drawSack(out: PixelBuffer, pose: SackPose, index: number, time: number): void {
    if (pose.solid <= 0) return
    const { scale } = this.layout
    const { model } = this
    const [x, y] = this.spot(pose.x, pose.y)
    const { light, main, dark } = PLAYER_LOOKS[index]
    // Co drugi worek leży głową w drugą stronę, więc stos się nie zlewa.
    const flip = index % 2 ? Math.PI : 0
    model.begin(time, scale)
    model.within([0, 0, 0], [0.12 * (1 - pose.upright), 0, pose.tilt + mix(flip, flip ? Math.PI * 1.5 : -Math.PI / 2, pose.upright)], () => buildSack(model, flip ? -pose.limp : pose.limp, pose.eyes, dyeOf([light, main, dark]), 500 + index * 40))
    model.paint(out, lensAt(x, y, scale, 0), { x: 0, y: -AWAY, facing: Math.PI, unit: 1 }, { light: 0.95, sun: SUN, fringe: FRINGE, solid: pose.solid })
  }

  private drawShadow(out: PixelBuffer, { x, y, solid }: SackPose, index: number): void {
    // Worek na stosie nie rzuca cienia na ziemię.
    if (index > 0 && y >= 22 && y < 60) return
    const { scale } = this.layout
    const [cx, cy] = this.spot(x, 0)
    const high = clamp01((y - 10) / 120)
    const [rx, ry] = [mix(48, 26, high) * scale, mix(8, 4, high) * scale]
    for (let dy = -Math.ceil(ry); dy <= ry; dy++) {
      for (let dx = -Math.ceil(rx); dx <= rx; dx++) {
        const near = 1 - Math.hypot(dx / rx, dy / ry)
        if (near > 0) out.set(Math.round(cx + dx), Math.round(cy + dy), sheer(BLACK, Math.min(0.75, near * 1.5) * (1 - high * 0.7) * solid))
      }
    }
  }

  /** Pył wirujący w smudze światła. */
  private drawMotes(out: PixelBuffer, time: number): void {
    const { center, ground, scale } = this.layout
    for (let i = 0; i < 54; i++) {
      const y = ((hash2(i, 601) + time * (0.012 + hash2(i, 602) * 0.022)) % 1) * ground
      const half = mix(18, 58, y / ground) * scale
      const x = center + (hash2(i, 603) * 2 - 1) * half + Math.sin(time * 0.7 + i) * 3
      const blink = wave(time * 0.8, 610 + i)
      if (blink > 0.35) out.set(Math.round(x), Math.round(y), sheer(MOTE, (blink - 0.35) * 0.9))
    }
  }

  // ---------- Postacie ----------

  private figure(out: PixelBuffer, hero: HeroKind, player: number, x: number, y: number, size: number, turn: number, facing: number, show: boolean, time: number, options: RenderOptions): void {
    // Model obraca się wokół stóp, a tu ma się kołysać wokół pasa.
    const middle = HALF * size
    const lens = lensAt(x + Math.sin(turn) * middle, y + (Math.cos(turn) - 1) * middle, size, HALF)
    const figure = { hero, look: PLAYER_LOOKS[player], stance: show ? 'show' : 'idle', candle: (options.sheerness ?? 1) > 0.55 && (options.solid ?? 1) === 1, fencing: hero === 'kmicic' } as const
    drawFigure(out, lens, { x: 0, y: -AWAY, facing, unit: 1, turn }, figure, time, { sun: SUN, ...options })
  }

  /** Postacie krążące nad workiem: ta nad nim jest wybrana, reszta czeka z boku i prześwituje. */
  private drawSpirits(out: PixelBuffer, { phase, elapsed }: RiteFrame, taken: readonly HeroKind[], poses: readonly SackPose[], time: number): void {
    const { scale, center, ground, reach } = this.layout
    const first = phase.name === 'sack' && phase.chosen.length === 0
    const born = first ? smooth((elapsed - RITE.emerge) / 850) : 1
    /** Kogo nikt nie wybrał, ten odpływa w górę; klejnoty Szamanki świeciłyby do końca, więc znika trochę wcześniej. */
    const leaving = phase.name === 'rouse' ? smooth(elapsed / 900) : 0
    if (born <= 0 || leaving >= 0.7) return
    const sack = poses[poses.length - 1]
    const [sackX, sackY] = this.spot(sack.x, sack.y)
    const picked = phase.name === 'possess' ? phase.choice : null
    const player = Math.min(PLAYER_LOOKS.length - 1, taken.length)
    const spirits = HEROES.filter((hero) => !taken.includes(hero)).map((hero) => {
      const angle = this.turn + (HEROES.indexOf(hero) * Math.PI * 2) / HEROES.length
      return { hero, seed: HEROES.indexOf(hero), side: Math.sin(angle), near: Math.cos(angle) }
    })
    for (const { hero, seed, side, near } of spirits.sort((a, b) => a.near - b.near)) {
      const front = clamp01((near + 0.5) / 1.5)
      // Kto okrąża worek z tyłu, na chwilę rozpływa się w mroku za wybraną postacią.
      const there = smooth((near + 0.92) / 0.6)
      if (there < 0.03 && hero !== picked) continue
      const float = Math.sin(time * 1.1 + seed * 2.1) * 2.6 + Math.sin(time * 0.63 + seed) * 1.4
      let x = center + side * reach
      let y = ground - (FLOAT + mix(4, 0, front) + float + leaving * 70) * scale
      let size = scale * mix(0.7, 1, smooth(front))
      let turn = Math.sin(time * 0.72 + seed * 1.9) * mix(0.16, 0.07, front)
      let facing = Math.PI + Math.sin(time * 0.5 + seed * 2) * 0.55
      let sheerness = mix(0.7, hero === 'dama' ? 0.88 : 1, smooth(front * 1.4 - 0.3)) * (1 - leaving) * there
      if (born < 1) {
        x = mix(sackX, x, born)
        y = mix(sackY, y, born)
        size *= mix(0.12, 1, born)
        facing += (1 - born) * 5
        sheerness *= 0.35 + born * 0.65
      }
      if (hero === picked) {
        // Wybrana postać zwija się w wir i wpada do worka.
        const t = clamp01(elapsed / RITE.merges)
        if (t >= 1) continue
        const pull = t * t * t
        x = mix(x, sackX, pull) + Math.sin(t * 13) * 7 * t * (1 - t) * 4 * scale
        y = mix(y - Math.sin(t * Math.PI) * 6 * scale, sackY, pull)
        size *= mix(1, 0.1, pull)
        turn += pull * 1.2
        facing += t * t * 11
        sheerness *= 1 - t * 0.45
      }
      // Blada poświata odcina ciemne postacie od muru.
      if (hero !== picked && born >= 1) this.halo(out, side * (reach / scale), (ground - y) / scale, mix(40, 58, front), GLOOM, (hero === 'dama' ? 0.5 : mix(0.36, 0.2, front)) * (1 - leaving) * there)
      this.figure(out, hero, player, x, y, size, turn, facing, front > 0.8 && hero !== picked && born >= 1, time, { light: mix(0.84, 1, front), sheerness })
    }
  }

  /** Worki pękły: stoją na ich miejscu prawdziwe postacie. */
  private drawAwakened(out: PixelBuffer, { players, elapsed }: RiteFrame, time: number): void {
    const solid = smooth((elapsed - RITE.bursts + 60) / 320)
    if (solid <= 0) return
    const { scale } = this.layout
    players.forEach(({ hero }, i) => {
      const [x, y] = this.spot((i - (players.length - 1) / 2) * gapOf(players.length), 60 - smooth((elapsed - RITE.bursts) / 900) * 12)
      this.figure(out, hero, i, x, y, scale * 0.95, 0, Math.PI + (i % 2 ? 0.3 : -0.3), false, time, { light: 1, solid })
    })
  }

  // ---------- Zdarzenia ----------

  private drawEvents(out: PixelBuffer, { phase, elapsed, players }: RiteFrame, poses: readonly SackPose[], time: number): void {
    const { scale } = this.layout
    const burst = (x: number, y: number, since: number, long: number, colors: readonly Color[], count: number, reach: number, fall: number, seed: number) => {
      const t = (elapsed - since) / long
      if (t > 0 && t < 1) drawBurst(out, ...this.spot(x, y), t, seed, { count, reach: reach * scale, fall: fall * scale, colors, size: Math.max(1, 2.4 * scale) })
    }
    const top = poses[poses.length - 1]
    const index = poses.length - 1
    const floor = restOf(index, players.length).lands - 10
    const { light, main, dark } = PLAYER_LOOKS[index]
    if (phase.name === 'sack') {
      if (index > 0) {
        burst(-20, floor, RITE.lands, 620, DUST, 16, 34, 8, 81)
        burst(20, floor, RITE.lands, 620, STRAW_BITS, 14, 38, 22, 82)
        return
      }
      burst(-24, 2, RITE.thuds, 760, DUST, 26, 46, 9, 79)
      burst(24, 2, RITE.thuds, 760, DUST, 26, 46, 9, 80)
      burst(0, 8, RITE.thuds, 700, STRAW_BITS, 18, 42, 26, 78)
      this.drawGhost(out, elapsed, top, time)
      const flash = (elapsed - RITE.enters) / 420
      if (flash > 0 && flash < 1) this.halo(out, top.x, top.y, mix(16, 58, flash), pack('#bff4ff'), (1 - flash) * 0.75)
      burst(0, 12, RITE.enters, 700, STRAW_BITS, 18, 40, 24, 83)
      const emerge = (elapsed - RITE.emerge) / 700
      if (emerge > 0 && emerge < 1) this.halo(out, top.x, top.y + 20 * emerge, 46, pack('#bff4ff'), (1 - emerge) * 0.5)
    } else if (phase.name === 'possess') {
      const flash = (elapsed - RITE.merges) / 420
      if (elapsed < RITE.merges) this.halo(out, top.x, top.y, 34 * (elapsed / RITE.merges), light, 0.45)
      else if (flash < 1) this.halo(out, top.x, top.y, mix(18, 62, flash), light, (1 - flash) * 0.8)
      burst(top.x, top.y, RITE.merges, 650, [light, main, dark], 22, 46, 10, 84)
      burst(0, floor + 2, RITE.sinks + 190, 600, DUST, 18, 42, 6, 85)
      burst(0, floor + 6, RITE.sinks + 190, 600, STRAW_BITS, 9, 30, 20, 86)
    } else if (phase.name === 'rouse') {
      poses.forEach(({ x, y }, i) => {
        const look = PLAYER_LOOKS[i]
        const swell = smooth((elapsed - 1100) / (RITE.bursts - 1100))
        const after = clamp01((elapsed - RITE.bursts) / 700)
        this.halo(out, x, y, mix(26, 58, swell) * (1 + after * 0.5), look.light, swell * (1 - after) * 0.85)
        burst(x, y, RITE.bursts, 1100, STRAW_BITS, 40, 62, 46, 87 + i)
        burst(x, y, RITE.bursts, 800, [look.light, look.main, look.dark], 20, 54, 0, 97 + i)
      })
    }
  }

  /** Ziarnista poświata wokół punktu. */
  private halo(out: PixelBuffer, x: number, y: number, radius: number, color: Color, power: number): void {
    if (power <= 0) return
    const [cx, cy] = this.spot(x, y)
    const r = Math.max(1, radius * this.layout.scale)
    for (let dy = -Math.ceil(r); dy <= r; dy++) {
      for (let dx = -Math.ceil(r); dx <= r; dx++) {
        const near = 1 - Math.hypot(dx, dy) / r
        if (near <= 0) continue
        const [px, py] = [Math.round(cx) + dx, Math.round(cy) + dy]
        const alpha = Math.floor((near * near * 1.3 + (hash2((px >> 1) + 60, (py >> 1) + 90) - 0.5) * 0.16) * 6) / 6
        if (alpha > 0) out.set(px, py, sheer(color, Math.min(0.92, alpha * power)))
      }
    }
  }

  /** Duch: spływa ze światła po spirali, ciągnie za sobą ogon i wchodzi w pierś worka. */
  private drawGhost(out: PixelBuffer, elapsed: number, sack: SackPose, time: number): void {
    const flight = (elapsed - RITE.ghost) / (RITE.enters - RITE.ghost)
    if (flight <= 0 || flight >= 1.12) return
    const { scale } = this.layout
    const { model } = this
    const at = (moment: number): Vec => {
      const t = clamp01(moment)
      const wide = 52 * (1 - t) ** 0.8 * Math.min(1, t * 5 + 0.2)
      return [Math.sin(t * 9.5) * wide + sack.x, mix(185, sack.y, t ** 1.15), Math.cos(t * 9.5) * wide * 0.5 + 14]
    }
    const [sx, sy] = this.spot(0, 0)
    const slim = 1 - smooth((flight - 0.86) / 0.22) * 0.75
    const spine = Array.from({ length: 9 }, (_, i) => at(flight - i * 0.021))
    const head = spine[0]
    model.begin(time, scale)
    if (flight < 1) {
      model.merged(() => {
        model.tube(spine, [7.5, 8, 7.2, 6, 4.8, 3.6, 2.6, 1.6, 0.6].map((r) => r * slim), SPIRIT, { sides: 7 })
        model.ball(head, [8.4 * slim, 9.4 * slim, 8.4 * slim], SPIRIT, 8)
      })
      for (const side of [-1, 1]) model.ball([head[0] + side * 3.2 * slim, head[1] + 1.5, head[2] + 8 * slim], [1.6, 2.4, 1.2], HOLLOW, 5)
      model.ball([head[0], head[1] - 3.6 * slim, head[2] + 8 * slim], [1.5, 2.1, 1], HOLLOW, 5)
    } else model.tube(spine, [0.8, 1.8, 2.6, 2.4, 1.6, 0.8], SPIRIT, { sides: 6 })
    this.halo(out, head[0], head[1], 30 * slim, pack('#8fdcea'), 0.42)
    model.paint(out, lensAt(sx, sy, scale, 0), { x: 0, y: -AWAY, facing: Math.PI, unit: 1 }, { sheerness: 0.74, sun: SUN })
  }

  // ---------- Przebudzenie ----------

  /** Powieki nad widokiem lochu: dwa mrugnięcia i oczy się otwierają. Środek zostaje przezroczysty. */
  private drawEyelids(out: PixelBuffer, elapsed: number, still: boolean): void {
    const { width, height } = this
    const open = still ? smooth(elapsed / 1200) : openAt(elapsed)
    out.clear()
    if (open >= 1) return
    for (let x = 0; x < width; x++) {
      const across = (x / width - 0.5) * 2
      const half = open * height * 0.78 * Math.sqrt(Math.max(0, 1 - (across * 0.72) ** 2))
      for (let y = 0; y < height; y++) {
        const past = Math.abs(y - height * 0.5) - half
        const edge = past / (height * 0.09) + 0.5
        if (edge > hash2((x >> 1) + 210, (y >> 1) + 120)) out.pixels[y * width + x] = BLACK
      }
    }
  }
}

/** Kolejne uchylenia powiek: [ms, otwarcie 0–1]. */
const LIDS = [[0, -0.1], [350, -0.1], [700, 0.2], [950, -0.1], [1100, -0.1], [1500, 0.5], [1750, 0.15], [2300, 1.05]] as const

function openAt(elapsed: number): number {
  const next = LIDS.findIndex(([at]) => at > elapsed)
  if (next < 0) return 1
  const [[from, a], [to, b]] = [LIDS[Math.max(0, next - 1)], LIDS[next]]
  return mix(a, b, smooth((elapsed - from) / (to - from)))
}

/** Oko naprzeciw punktu (`x`, `y`); `h` to wysokość modelu, która ma tam wypaść. */
const lensAt = (x: number, y: number, scale: number, h: number) => ({ x: 0, y: 0, h, fx: 0, fy: -1, focal: AWAY * scale, horizon: y, center: x })

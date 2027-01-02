import { PARADE, paradeTimes } from '../game/config.ts'
import type { HeroKind, Player } from '../game/types.ts'
import { drawBurst } from './effects.ts'
import { drawFigure, type Figure } from './figures.ts'
import { drawWriting } from './graffiti.ts'
import { FRINGE, type RenderOptions, type Vec } from './model.ts'
import { blend, dim, pack, PLAYER_LOOKS, sheer, tones, type Color } from './palette.ts'
import { UPRIGHT, type BodyPose } from './poses.ts'
import { hash2, PixelBuffer, wave } from './spray.ts'

// Przedstawienie postaci przed grą. Najpierw kamera zjeżdża od dziury w suficie do postaci, które w nią patrzą i zapalają
// świece. Potem każda w zwolnionym tempie wychodzi z mroku i świeca podświetla jej twarz. Na koniec wszyscy stają
// nad grobem Zebera, a wtedy zapada się pod nimi ziemia. Miejsca są w pikselach obrazu, a wielkości w jednostkach modelu.

/** Żart psa spawacza: [ms od początku żartu, napis]. Ostatniego zdania pies nie kończy. */
export const JOKE: readonly (readonly [number, string])[] = [
  [300, 'Dobra, na rozluźnienie. Znacie ten o psie spawaczu?'],
  [2500, 'Przychodzi pies spawacz do weterynarza, a ten mówi: „Panie, ma pan iskrę w oku!”'],
  [5900, 'A pies na to: „To nie iskra, panie doktorze, to…'],
]

/** Chwile sceny przy grobie, w ms od jej początku. */
export const GRAVE = { reads: 300, smears: 1900, smeared: 3100 } as const
/** Chwile pod dziurą w suficie. */
export const HOLE = { shadow: 700, pans: 1100, panned: 2100, lights: 2150 } as const

const AWAY = 320
/** Połowa wzrostu i wysokość twarzy, w jednostkach modelu. */
const WAIST = 41
const FACE = 73

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const smooth = (t: number): number => {
  const c = clamp01(t)
  return c * c * (3 - 2 * c)
}
const toneOf = (ramp: readonly Color[], level: number): Color => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(level * ramp.length)))]
function noise(x: number, y: number, seed: number): number {
  const [u, v] = [Math.floor(x), Math.floor(y)]
  const [fx, fy] = [smooth(x - u), smooth(y - v)]
  const at = (i: number, j: number) => hash2(u + i + 4000, (v + j) * 13 + seed)
  return mix(mix(at(0, 0), at(1, 0), fx), mix(at(0, 1), at(1, 1), fx), fy)
}

const BLACK = pack('#000000')
const WARM = pack('#ff9a3a')
const SKY = tones(8, '#3a4a5c', '#6f8ba0', '#a9c4cc', '#e9f3dc')
const BEAM = pack('#e4e2b0')
const WALL = tones(9, '#030305', '#0a0910', '#15131c', '#25212c', '#3a343e', '#57504f', '#7a6f62')
const MOSS = tones(9, '#040507', '#0d1411', '#1b2c1d', '#31502a', '#55762f', '#8a9f45')
const DIRT = tones(9, '#050407', '#120d10', '#241a1c', '#40302c', '#63503f', '#8a7350')
const STONE = tones(10, '#07070b', '#14141b', '#26262e', '#3d3d45', '#5a5a60', '#7f7f80', '#a8a69f')
const DUST = ['#8a7652', '#5f4f3a', '#3c3229'].map(pack)
const STRAW = ['#ffe9a0', '#d9ac4c', '#8f6a2c'].map(pack)
const SUN: Vec = [0.18, 0.86, 0.48]

interface ParadeFrame {
  heroes: number
  joke: boolean
  players: readonly Player[]
  elapsed: number
  time: number
  still: boolean
}

/** Światło świecy w jednym punkcie obrazu: środek, zasięg i siła. */
interface Glow {
  x: number
  y: number
  reach: number
  power: number
}

export class ParadeView {
  private readonly width: number
  private readonly height: number
  /** Piksele na jednostkę modelu, gdy w kadrze mieszczą się całe postacie. */
  private readonly unit: number
  /** Loch od dziury w suficie aż po ziemię: dwa ekrany jeden pod drugim. */
  private readonly shaft: PixelBuffer
  /** Mur, przed którym postacie idą ze świecami; szerszy od ekranu, bo się przesuwa. */
  private readonly passage: PixelBuffer
  private readonly yard: PixelBuffer

  constructor(width: number, height: number) {
    this.width = width
    this.height = height
    this.unit = Math.min(height / 150, width / 330)
    this.shaft = this.paintShaft()
    this.passage = this.paintPassage()
    this.yard = this.paintYard()
  }

  draw(out: PixelBuffer, frame: ParadeFrame): void {
    const { elapsed } = frame
    const times = paradeTimes(frame)
    if (elapsed < PARADE.look) this.drawHole(out, frame)
    else if (elapsed < times.grave) {
      const index = Math.min(frame.players.length - 1, Math.floor((elapsed - PARADE.look) / times.face))
      this.drawFace(out, frame, index, (elapsed - PARADE.look) / times.face - index)
    } else this.drawGrave(out, frame, elapsed - times.grave, elapsed - times.jokes, elapsed - times.falls)
  }

  // ---------- Kulisy ----------

  /** Cegła w tym miejscu muru: jasność 0–1, ciemna w spoinach. */
  private brick(x: number, y: number, seed: number): number {
    const [wide, tall] = [Math.max(12, 25 * this.unit), Math.max(6, 12 * this.unit)]
    const row = Math.floor(y / tall)
    const across = x / wide + (row % 2) * 0.5
    const seam = y - row * tall < 1.2 || (across - Math.floor(across)) * wide < 1.2
    return (0.55 + hash2(Math.floor(across) + 70, row + seed) * 0.45) * (seam ? 0.35 : 1)
  }

  private paintShaft(): PixelBuffer {
    const { width, height, unit } = this
    const out = new PixelBuffer(width, height * 2)
    const [cx, cy] = [width / 2, height * 0.42]
    const [rx, ry] = [62 * unit, 34 * unit]
    const ground = height * 2 - 26 * unit
    const foot = ground - 22 * unit
    for (let y = 0; y < height * 2; y++) {
      for (let x = 0; x < width; x++) {
        const grain = hash2((x >> 1) + 900, (y >> 1) + 50) - 0.5
        const [dx, dy] = [(x - cx) / rx, (y - cy) / ry]
        // Postrzępiony brzeg dziury: wyrwane cegły.
        const jag = (hash2(Math.floor(Math.atan2(dy, dx) * 5) + 60, 7) - 0.5) * 0.34 + (noise(x / 5, y / 5, 9) - 0.5) * 0.2
        const gone = Math.hypot(dx, dy) + jag
        let color: Color
        if (gone < 1) color = toneOf(SKY, 0.35 + (1 - gone) * 0.5 + noise(x / 22, y / 9, 15) * 0.3 + grain * 0.1)
        else if (gone < 1.16 && y < height) color = toneOf(WALL, 0.95 - (gone - 1) * 2 + grain * 0.2)
        else if (y < foot) {
          const far = Math.hypot((x - cx) / (width * 0.5), (y - cy) / (height * 0.9))
          const near = 0.06 + (y < height ? Math.max(0, 0.75 - far) : Math.exp(-(((x - cx) / (105 * unit)) ** 2)) * 0.5)
          const level = near * this.brick(x, y, 200) + grain * 0.08
          color = noise(x / 11, y / 15, 21) + (y / foot) ** 6 * 0.35 > 0.86 ? toneOf(MOSS, level * 0.9) : toneOf(WALL, level)
        } else {
          const lit = Math.max(0, 1 - Math.hypot((x - cx) / (110 * unit), (y - ground) / (34 * unit)))
          const lump = noise(x / 7, y / 3.4, 31) * 0.6 + noise(x / 19, y / 8, 32) * 0.4
          color = toneOf(lump > 0.46 ? MOSS : DIRT, (0.12 + lit * 0.7) * (0.55 + lump * 0.6) + grain * 0.12)
        }
        // Smuga światła od dziury po ziemię, coraz szersza.
        if (gone >= 1 && y > cy && y < ground + 8 * unit) {
          const inside = 1 - Math.abs(x - cx) / mix(rx * 0.95, 84 * unit, (y - cy) / (ground - cy))
          if (inside > 0) color = blend(color, sheer(BEAM, Math.max(0, smooth(inside * 1.7) * 0.2 * (0.75 + noise(x / 6, 1, 41) * 0.5) + grain * 0.05)))
        }
        out.pixels[y * width + x] = color
      }
    }
    return out
  }

  private paintPassage(): PixelBuffer {
    const { height } = this
    const width = Math.round(this.width * 1.4)
    const out = new PixelBuffer(width, height)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const grain = hash2((x >> 1) + 300, (y >> 1) + 20) - 0.5
        const level = 0.62 * this.brick(x / 1.7, y / 1.7, 90) + grain * 0.12
        out.pixels[y * width + x] = noise(x / 16, y / 20, 51) > 0.66 ? toneOf(MOSS, level * 0.85) : toneOf(WALL, level)
      }
    }
    return out
  }

  /** Gdzie na obrazie stoi kamień: środek, połowa szerokości, góra i dół. */
  private stone(): { cx: number; half: number; top: number; bottom: number } {
    const { width, height } = this
    return { cx: width / 2, half: Math.min(width * 0.25, height * 0.42), top: height * 0.06, bottom: height * 0.8 }
  }

  private paintYard(): PixelBuffer {
    const { width, height } = this
    const out = new PixelBuffer(width, height)
    const { cx, half, top, bottom } = this.stone()
    const arch = half * 0.62
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const grain = hash2((x >> 1) + 500, (y >> 1) + 70) - 0.5
        const dx = (x - cx) / half
        const edge = 1 + (noise(x / 8, y / 8, 61) - 0.5) * 0.07
        const roof = top + arch * (1 - Math.sqrt(Math.max(0, 1 - (dx / edge) ** 2)))
        const inside = Math.abs(dx) < edge && y > roof && y < bottom + noise(x / 6, 2, 62) * 8
        let color: Color
        if (inside) {
          const rim = Math.min((edge - Math.abs(dx)) * half, y - roof)
          const crack = Math.abs(dx - 0.62 - (noise(3, y / 9, 63) - 0.5) * 0.3) * half < 0.8 && y < height * 0.46
          const level = 0.66 + noise(x / 14, y / 11, 64) * 0.24 + grain * 0.16 + (rim < 3 ? 0.24 : rim < 6 ? -0.22 : 0) - (crack ? 0.4 : 0)
          const moss = noise(x / 12, y / 12, 65) + Math.max(0, (y - height * 0.56) / height) * 1.3
          color = moss > 0.86 ? toneOf(MOSS, level) : toneOf(STONE, level)
        } else if (y > bottom - 6 + noise(x / 9, 4, 66) * 8) {
          const lump = noise(x / 8, y / 4, 67)
          color = toneOf(lump > 0.55 ? MOSS : DIRT, 0.3 + lump * 0.5 + grain * 0.16)
        } else color = toneOf(WALL, 0.45 * this.brick(x, y, 300) + grain * 0.08)
        out.pixels[y * width + x] = color
      }
    }
    // Siano i pióra u stóp kamienia, a na nim ptasie odchody.
    for (let i = 0; i < 150; i++) {
      const x = cx + (hash2(i, 71) - 0.5) * half * 3.2
      const y = bottom + (hash2(i, 72) ** 1.5 * 0.9 - 0.1) * (height - bottom)
      const way = (hash2(i, 73) - 0.5) * 2.4
      for (let s = 0; s < 4 + hash2(i, 74) * 9; s++) out.set(Math.round(x + s * Math.cos(way)), Math.round(y + s * Math.sin(way) * 0.5), dim(STRAW[i % 3], 0.75))
    }
    for (let i = 0; i < 5; i++) {
      const x = cx + (hash2(i, 81) - 0.5) * half * 1.5
      const long = height * (0.04 + hash2(i, 82) * 0.1)
      const from = top + arch * (1 - Math.sqrt(Math.max(0, 1 - ((x - cx) / half) ** 2)))
      for (let s = 0; s < long; s++) for (let w = -2; w <= 2; w++) if (Math.abs(w) < 2.6 - (s / long) * 2 + (noise(s / 3, i, 83) - 0.5)) out.set(Math.round(x + w), Math.round(from + s), toneOf(STONE, 0.99 - Math.abs(w) * 0.06))
    }
    return out
  }

  // ---------- Wspólne ----------

  /** Postać, której wysokość `h` wypada w punkcie (`x`, `y`). */
  private figure(out: PixelBuffer, player: Player, index: number, x: number, y: number, size: number, h: number, extra: Partial<Figure>, time: number, facing = Math.PI, options: RenderOptions = {}): void {
    const figure: Figure = { hero: player.hero as HeroKind, look: PLAYER_LOOKS[index], stance: 'idle', candle: false, fencing: false, ...extra }
    drawFigure(out, { x: 0, y: 0, h, fx: 0, fy: -1, focal: AWAY * size, horizon: y, center: x }, { x: 0, y: -AWAY, facing, unit: 1 }, figure, time, { sun: SUN, fringe: FRINGE, ...options })
  }

  /** Zostawia tylko to, co oświetlają świece: reszta tonie w ziarnistym mroku. */
  private shade(out: PixelBuffer, glows: readonly Glow[], ambient: number, time: number): void {
    const { width, height } = this
    const live = glows.filter(({ power }) => power > 0)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let lit = ambient
        for (const { x: gx, y: gy, reach, power } of live) {
          const near = 1 - Math.sqrt((x - gx) ** 2 + (y - gy) ** 2) / reach
          if (near > 0) lit += near * (1.4 - near * 0.4) * power
        }
        const i = y * width + x
        const level = Math.floor((Math.min(1.1, lit) + (hash2((x >> 1) + Math.floor(time * 8) * 7, (y >> 1) + 40) - 0.5) * 0.1) * 10) / 10
        if (level <= 0) out.pixels[i] = BLACK
        else {
          if (level < 1) out.pixels[i] = dim(out.pixels[i], level)
          if (lit > ambient + 0.1) out.pixels[i] = blend(out.pixels[i], sheer(WARM, Math.min(0.14, (lit - ambient) * 0.14)))
        }
      }
    }
  }

  /** Gdy ziemia się trzęsie, obraz skacze o kilka pikseli. */
  private shake(out: PixelBuffer, x: number, y: number): void {
    if (x === 0 && y === 0) return
    const { width, height } = this
    const copy = out.pixels.slice()
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const from = Math.max(0, Math.min(height - 1, row + y)) * width + Math.max(0, Math.min(width - 1, column + x))
        out.pixels[row * width + column] = copy[from]
      }
    }
  }

  /** Odstęp między postaciami stojącymi w rzędzie, w jednostkach modelu. */
  private gap = (count: number): number => (count > 1 ? Math.min(66, 250 / (count - 1)) : 0)

  // ---------- Dziura w suficie ----------

  private drawHole(out: PixelBuffer, { players, elapsed, time, still }: ParadeFrame): void {
    const { width, height, unit } = this
    const pan = still ? (elapsed > HOLE.pans + 400 ? 1 : 0) : smooth((elapsed - HOLE.pans) / (HOLE.panned - HOLE.pans))
    const from = Math.round(pan * height)
    out.pixels.set(this.shaft.pixels.subarray(from * width, (from + height) * width))
    // Coś przelatuje nad dziurą: długi cień z dziobem.
    const pass = (elapsed - HOLE.shadow) / 520
    if (pass > 0 && pass < 1) this.drawOmen(out, mix(-90, 90, pass) * unit + width / 2, height * 0.42 - from, pass)
    // Siano, pióra i pył lecą w smudze światła.
    for (let i = 0; i < 70; i++) {
      const fall = (hash2(i, 601) + (still ? 0 : time) * (0.05 + hash2(i, 602) * 0.09)) % 1
      const y = height * 0.42 + fall * height * 1.5 - from
      const x = width / 2 + (hash2(i, 603) - 0.5) * mix(90, 150, fall) * unit + Math.sin(time * 1.3 + i) * 4
      const color = i % 3 ? BEAM : STRAW[i % 2]
      if (wave(time * 0.8, 610 + i) > 0.3) for (let s = 0; s < (i % 3 ? 1 : 4); s++) out.set(Math.round(x + s), Math.round(y + Math.sin(time * 2 + i + s * 0.4) * 1.4), sheer(color, 0.75))
    }
    const size = unit * (players.length > 4 ? 0.88 : 1)
    const ground = height * 2 - 20 * unit - from
    const glows: Glow[] = []
    players.forEach((player, i) => {
      // Świece zapalają się po kolei, a wtedy głowy opadają z powrotem.
      const lit = elapsed - HOLE.lights - (i * 850) / players.length
      const x = width / 2 + (i - (players.length - 1) / 2) * this.gap(players.length) * unit
      const pose: BodyPose = { ...UPRIGHT, head: -0.62 * (1 - smooth(lit / 500)), pitch: -0.1 * (1 - smooth(lit / 500)) }
      if (ground - 110 * size < height) this.figure(out, player, i, x, ground - WAIST * size, size, WAIST, { candle: lit > 0, pose }, time, Math.PI + (i - (players.length - 1) / 2) * 0.16, { light: 0.95 })
      if (lit > 0) glows.push({ x: x + 17 * size, y: ground - 67 * size, reach: 74 * unit, power: smooth(lit / 200) * (0.6 + Math.exp(-lit / 120)) })
    })
    const dusk = 1 - smooth((elapsed - PARADE.look + 420) / 400)
    const dawn = smooth(elapsed / 500)
    this.shade(out, glows.map((glow) => ({ ...glow, power: glow.power * dusk })), Math.max(0, mix(1, 0.62, pan) * dawn * dusk), time)
  }

  /** Cień ptaka z długim dziobem na tle nieba. */
  private drawOmen(out: PixelBuffer, x: number, y: number, pass: number): void {
    const { unit } = this
    const beat = Math.sin(pass * 9)
    const blot = (px: number, py: number, rx: number, ry: number) => {
      const [wide, tall] = [rx * unit, ry * unit]
      for (let dy = -Math.ceil(tall); dy <= tall; dy++) for (let dx = -Math.ceil(wide); dx <= wide; dx++) if ((dx / wide) ** 2 + (dy / tall) ** 2 < 1) out.set(Math.round(x + px * unit + dx), Math.round(y + py * unit + dy), BLACK)
    }
    blot(0, 0, 15, 8)
    blot(17, -5, 8, 7)
    for (let s = 0; s < 20; s++) blot(24 + s, -4 + s * 0.22, 1.2, 3.4 - s * 0.15)
    for (let s = 0; s < 34; s++) blot(-s * 0.6, -s * beat * 0.7 - 3, 5 - s * 0.07, 2.4)
  }

  // ---------- Twarze ----------

  private drawFace(out: PixelBuffer, { players, time, still }: ParadeFrame, index: number, t: number): void {
    const { width, height, passage } = this
    const player = players[index]
    const side = index % 2 ? 1 : -1
    // Szybki krok, a potem czas prawie staje: twarz wisi w blasku świecy.
    const walk = still ? 0.5 : t < 0.2 ? smooth(t / 0.2) * 0.42 : t < 0.84 ? 0.42 + ((t - 0.2) / 0.64) * 0.16 : 0.58 + ((t - 0.84) / 0.16) ** 2 * 0.5
    const lift = player.hero === 'szamanka' ? 2 : player.hero === 'papug' ? -3 : 0
    const size = (height / 47) * mix(0.55, 1.35, walk)
    const x = width * (0.5 - side * 0.13) + side * (0.5 - walk) * width * 0.34
    const y = height * mix(0.52, 0.47, walk) + Math.sin(walk * 22) * height * 0.012
    const shift = Math.round(clamp01(0.5 + side * (walk - 0.5) * 0.7) * (passage.width - width))
    for (let row = 0; row < height; row++) out.pixels.set(passage.pixels.subarray(row * passage.width + shift, row * passage.width + shift + width), row * width)
    const stride = Math.sin(walk * 17)
    this.figure(out, player, index, x, y, size, FACE + lift, { candle: true, stride, gaze: side * mix(-0.3, 0.12, walk), pose: { ...UPRIGHT, head: mix(0.16, -0.06, walk) } }, time, Math.PI + side * mix(0.5, 0.12, walk), { sun: [0.62, -0.12, 0.72], light: 1 })
    const shine = smooth((t - 0.04) / 0.2) * (1 - smooth((t - 0.9) / 0.1))
    const flicker = 1 + (wave(time * 7, 31) - 0.5) * 0.14
    this.shade(out, [{ x: x + 15 * size, y: y + 5 * size, reach: height * 0.95 * mix(0.5, 1.05, shine), power: 1.15 * shine * flicker }], 0, time)
  }

  // ---------- Grób ----------

  private drawGrave(out: PixelBuffer, { players, time, still }: ParadeFrame, since: number, jokes: number, falls: number): void {
    const { width, height, unit } = this
    out.pixels.set(this.yard.pixels)
    const { cx, half } = this.stone()
    const grid = half / 42
    const at = (x: number, y: number, scale: number) => (u: number, v: number) => ({ x: x + u * scale, y: y - v * scale, scale })
    const anywhere = () => true
    drawWriting(out, 'TU LEŻY', 'grave', 0.05, at(cx, height * 0.19, grid * 1.05), anywhere, { neat: true })
    drawWriting(out, 'ZEBER', 'grave', 0, at(cx, height * 0.315, grid * 2.1), anywhere, { neat: true })
    drawWriting(out, 'POLEGŁ W WALCE|Z RODEM PAPUGÓW', 'grave', 0.05, at(cx, height * 0.48, grid * 0.93), anywhere, { neat: true })
    const smear = (since - GRAVE.smears) / (GRAVE.smeared - GRAVE.smears)
    if (smear > 0) drawWriting(out, 'ON ŻYJE!', 'blood', 0.85, at(cx, height * 0.685, grid * 1.8), anywhere, { seed: 7, shown: clamp01(smear) })

    const falling = falls > 0
    const drop = clamp01(falls / PARADE.falls)
    // Pęknięcia rozchodzą się po ziemi.
    const ground = height * 0.8
    if (falling) {
      for (let i = 0; i < 9; i++) {
        let [x, y] = [cx + (i - 4) * 9 * unit, ground + 4]
        for (let s = 0; s < 46 * smooth(falls / 500); s++) {
          x += ((i - 4) * 0.5 + (hash2(i, s + 90) - 0.5) * 4) * unit * 0.8
          y += (hash2(s, i + 91) * 1.5 - 0.2) * unit
          for (let w = -1; w <= 1 + drop * 3; w++) out.set(Math.round(x), Math.round(y + w), BLACK)
        }
      }
    }

    // Wszyscy stoją tyłem do widza, przodem do grobu; pies spawacz odwraca się, żeby opowiedzieć żart.
    const talking = jokes > 0 && players.some(({ hero }) => hero === 'spawacz')
    const size = unit * 0.96
    const glows: Glow[] = [{ x: cx, y: height * 0.5, reach: width * 0.46, power: 0.85 * smooth(since / 700) }]
    const count = players.length
    players.forEach((player, i) => {
      const teller = talking && player.hero === 'spawacz'
      // Środek zostaje wolny, żeby było widać napis.
      const slot = (i + 0.5) / count - 0.5
      const x = cx + Math.sign(slot || 1) * (0.28 + Math.abs(slot) * 0.4) * width
      const late = (falls - 480 - i * 90) / 620
      const sink = falling && late > 0 ? late * late * height * 1.1 : 0
      const pose: BodyPose = late > 0 ? { ...UPRIGHT, arms: smooth(late * 3), head: -0.5 * smooth(late * 2), pitch: 0.2 } : UPRIGHT
      const toward = Math.sign(cx - x) * 0.35
      const turn = teller ? Math.PI + toward * smooth(jokes / 400) : falling && late > -0.4 ? Math.PI * 0.6 * Math.sign(cx - x) : toward * -1
      const feet = height * 1.04 + (i % 2) * 5 * unit + sink
      if (feet - 100 * size < height) this.figure(out, player, i, x, feet - WAIST * size * 1.25, size * 1.25, WAIST, { candle: late <= 0, gaze: teller ? Math.sin(time * 1.7) * 0.25 : 0, talk: teller ? 1 : 0, pose }, time, turn, { light: 0.9 })
      if (late < 1) glows.push({ x, y: feet - 84 * size, reach: 92 * unit, power: (teller ? 0.75 : 0.42) * smooth(since / 600) })
    })
    if (falling && !still) {
      for (let i = 0; i < 6; i++) drawBurst(out, cx + (i - 2.5) * 46 * unit, ground + 16 * unit, clamp01((falls - 250 - i * 70) / 1100), 300 + i, { count: 22, reach: 50 * unit, fall: 24 * unit, colors: i % 2 ? STRAW : DUST, size: Math.max(1, 2.6 * unit) })
    }
    this.shade(out, glows.map((glow) => ({ ...glow, power: glow.power * (1 - smooth((falls - 1250) / 500)) })), 0.12 * (1 - smooth((falls - 1250) / 400)), time)
    if (falling && !still) {
      const power = 5 * (1 - drop * 0.5) * unit
      this.shake(out, Math.round(Math.sin(time * 61) * power), Math.round(Math.cos(time * 53) * power - smooth((falls - 700) / 1100) * height * 0.3))
    }
  }
}

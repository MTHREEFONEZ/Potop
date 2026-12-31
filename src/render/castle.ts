import { drawEarthChunk } from './chunks.ts'
import { blend, dim, pack, sheer, tones, type Color } from './palette.ts'
import { hash2, PixelBuffer, wave } from './spray.ts'

// Ekran tytułowy: gracz stoi na skarpie i patrzy na zamek w Kamieńcu Podolskim o zmierzchu, a po „Graj" ta sama
// skarpa zapada się pod nim. Zamek pochodzi ze zdjęcia: każdy jego piksel dostaje odcień z palety zmierzchu i ziarno
// sprayu. Każdy plan (niebo, wzgórza, zamek na skale, zarośla w kanionie, skarpa pod nogami) powstaje raz, na zapas
// większy od ekranu, a w każdej klatce plany tylko przesuwają się względem siebie.

/** Ile pikseli plany wystają poza ekran z każdej strony. Skarpa sięga głębiej, pod same nogi. */
const SPARE = 44
/** Wysokość ekranu, dla której dobrane są wszystkie wymiary. */
const DRAFT = 216
/** Tyle wierszy pikseli ma mniej więcej cała scena: gęściej niż w lochu, bo zamek stoi daleko i jest pełen szczegółów. */
const ROWS = 360

/** Bok piksela tej sceny w pikselach CSS: zawsze całkowita liczba pikseli ekranu. */
export const vistaPixel = (height: number, ratio: number): number => Math.max(2, Math.round((height * ratio) / ROWS)) / ratio
/** Ile pikseli obraz wystaje poza ekran z każdej strony, żeby rozkołysana kamera nie odsłoniła jego brzegu. */
export const vistaMargin = (height: number): number => Math.ceil((height / DRAFT) * 12)

/** Kolejne chwile upadku, w ms od wciśnięcia „Graj": ziemia pęka, osuwa się, a na końcu jest już tylko mrok. */
export const PLUNGE = { drops: 1150, dark: 2300, black: 3300 } as const

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const smooth = (t: number): number => {
  const c = clamp01(t)
  return c * c * (3 - 2 * c)
}

// ---------- Szum ----------

/** Bok kafla z szumem; kafel powtarza się bez szwu, więc chmury i mgły mogą płynąć bez końca. */
const TILE = 256
const wrap = (v: number): number => v & (TILE - 1)

/** Kafel gładkiego szumu 0–1 z kilku warstw; `wide` i `tall` to wielkość największych plam. */
function noiseTile(wide: number, tall: number, layers: number, seed: number): Float32Array {
  const out = new Float32Array(TILE * TILE)
  let sum = 0
  for (let layer = 0; layer < layers; layer++) {
    const [w, h] = [Math.max(2, wide >> layer), Math.max(2, tall >> layer)]
    const [columns, rows] = [TILE / w, TILE / h]
    const part = 0.5 ** layer
    sum += part
    for (let y = 0; y < TILE; y++) {
      const v = Math.floor(y / h)
      const fy = smooth(y / h - v)
      for (let x = 0; x < TILE; x++) {
        const u = Math.floor(x / w)
        const fx = smooth(x / w - u)
        const at = (i: number, j: number) => hash2(((u + i) % columns) + layer * 977, ((v + j) % rows) + seed)
        out[y * TILE + x] += part * mix(mix(at(0, 0), at(1, 0), fx), mix(at(0, 1), at(1, 1), fx), fy)
      }
    }
  }
  return out.map((v) => clamp01((v / sum - 0.5) * 1.7 + 0.5))
}

const sample = (tile: Float32Array, x: number, y: number): number => tile[wrap(Math.floor(y)) * TILE + wrap(Math.floor(x))]
/** Krople sprayu 2 × 2, takie jak na murach lochu. */
const grainAt = (x: number, y: number, seed: number): number => hash2((x >> 1) + 3000, (y >> 1) * 7 + seed) - 0.5
const toneOf = (ramp: readonly Color[], level: number): Color => ramp[Math.max(0, Math.min(ramp.length - 1, Math.floor(level * ramp.length)))]

// ---------- Kolory zmierzchu ----------

const SKY = tones(11, '#0a0818', '#141030', '#241a45', '#432552', '#74305a', '#b0484f', '#e07a45', '#f2ad62')
const FAR = tones(5, '#1c1636', '#2c2046', '#472c52', '#693b56')
const FIELD = tones(6, '#141226', '#1f1c30', '#2c2a38', '#423a3e', '#5e4a42')
const ROCK = tones(8, '#0c0817', '#1c1228', '#33203a', '#533545', '#7b5050', '#a87560')
const GRASS = tones(6, '#0a0b14', '#10161a', '#1a261f', '#2a3822', '#444d2a')
const BUSH = tones(5, '#07070f', '#0d1218', '#16221d', '#263522')
const SOIL = tones(8, '#06040a', '#120a12', '#22131a', '#392122', '#54332a', '#765039')
const TURF = tones(6, '#040509', '#090f10', '#111d16', '#1e301b', '#364d26', '#66803a')
const FOG = tones(4, '#120a22', '#2a1740', '#4c2a63')
const VIOLET = pack('#8a4fd0')
const BLACK = pack('#000000')
const CROW = pack('#0c0818')

const WALL = tones(8, '#160d1e', '#33223c', '#5a3d50', '#8a6060', '#bb8468', '#e2ab7f', '#f7d5ab')
const BRICK = tones(6, '#24101f', '#52243a', '#8a3638', '#c25a3c', '#ec8a52')
const SLATE = tones(6, '#140f20', '#2f2540', '#574560', '#8d7084', '#d6a7a0')


/** Gotowe wyniki `dim` dla dziesięciu poziomów światła, osobno dla każdej składowej koloru: liczone co piksel spowalniały menu. */
const dimmed = (shift: number) => Uint32Array.from({ length: 11 * 256 }, (_, i) => dim(((i & 255) << shift) >>> 0, (i >> 8) / 10) & (255 << shift))
const DIM_RED = dimmed(0)
const DIM_GREEN = dimmed(8)
const DIM_BLUE = dimmed(16)

// ---------- Zdjęcie ----------

/** Rozmiar zdjęcia. W jego pikselach podane są wszystkie miejsca poniżej. */
const PHOTO = { width: 1920, height: 1080 } as const
type Point = readonly [x: number, y: number]
const FLAGS: readonly Point[] = [[953, 100], [1014, 82], [1234, 76]]
const FIRES: readonly (readonly [x: number, y: number, size: number])[] = [
  [692, 283, 0.6], [812, 232, 0.8], [1014, 192, 0.6], [1236, 190, 0.6], [1356, 242, 0.8], [1640, 232, 0.8], [1040, 357, 0.6], [1260, 369, 0.7], [1514, 352, 0.7],
]
/** Wysokość, na której gaśnie słońce, i ta, od której zaczyna się kanion. */
const HORIZON = 262
const CANYON = 470

// ---------- Niebo, ognie i kruki ----------

/** Niebo o zmierzchu z płynącymi chmurami; `horizon` to wysokość, na której gaśnie słońce. */
function skyAt(x: number, y: number, width: number, horizon: number, time: number, cloud: Float32Array, broad: number): Color {
  const up = clamp01((horizon - y) / (horizon + 10))
  const grain = grainAt(x | 0, y | 0, 26)
  // Zachód jest po prawej, więc tam niebo świeci dłużej.
  const west = (x / width - 0.5) * 0.16
  const day = (1 - up) ** 1.9 * 0.92 + west * (1 - up)
  const high = sample(cloud, (x * 0.62) / broad + time * 1.5, (y * 1.15) / broad) * 0.65 + sample(cloud, (x * 0.34) / broad - time * 0.7 + 60, (y * 0.8) / broad + 30) * 0.5
  const veil = clamp01((high - 0.55) * 2.4)
  // Chmury są ciemne, ale od spodu, tuż nad horyzontem, łapią żar.
  const lit = veil > 0.05 && veil < 0.32 ? 0.13 * (1 - up) : 0
  return toneOf(SKY, day * (1 - veil * 0.52) + lit + grain * 0.075)
}

/** Migoczący płomień z poświatą. */
function drawLamp(out: PixelBuffer, [x, y]: Point, big: number, time: number, seed: number, power = 1): void {
  const flicker = 0.75 + wave(time * 7, seed) * 0.5
  const reach = 11 * big * (0.9 + flicker * 0.15)
  for (let dy = -Math.ceil(reach); dy <= reach; dy++) {
    for (let dx = -Math.ceil(reach); dx <= reach; dx++) {
      const k = 1 - Math.hypot(dx, dy) / reach
      if (k <= 0) continue
      const px = Math.round(x) + dx
      const py = Math.round(y) + dy
      const alpha = Math.floor((k * k * 0.75 * flicker + grainAt(px, py, 27) * 0.12) * 7) / 7
      if (alpha > 0) out.set(px, py, sheer(k > 0.8 ? pack('#ffe39a') : pack('#ff8a35'), Math.min(0.95, alpha * power)))
    }
  }
  out.set(Math.round(x), Math.round(y), sheer(pack('#fff3c4'), power))
}

/** Chorągiew powiewająca z czubka wieży. */
function drawFlag(out: PixelBuffer, [x, y]: Point, size: number, time: number, seed: number): void {
  const long = Math.max(4, Math.round(9 * size))
  for (let d = 0; d < 9 * size; d++) out.set(Math.round(x), Math.round(y + d), CROW)
  for (let s = 0; s < long; s++) {
    const lift = Math.sin(time * 6 - s * 0.75 + seed) * (s / long) * 1.6
    const tall = Math.max(1, Math.round((1 - (s / long) * 0.7) * 3.4 * size))
    for (let d = 0; d < tall; d++) out.set(Math.round(x + 1 + s), Math.round(y + lift + d), pack(d === 0 ? '#d9434d' : '#7c2036'))
  }
}

/** Kruk w locie, widziany z daleka. */
function drawCrow(out: PixelBuffer, [x, y]: Point, time: number, seed: number): void {
  const flap = Math.sin(time * (7 + seed) + seed * 2)
  const wing = seed % 3 === 0 ? 3 : 2
  for (let s = -wing; s <= wing; s++) out.set(Math.round(x + s), Math.round(y - Math.abs(s) * flap * 0.7), CROW)
}

// ---------- Plany ----------

class Layer extends PixelBuffer {
  /** Jak mocno plan rusza się z kamerą: im bliżej, tym mocniej. */
  readonly depth: number
  constructor(width: number, height: number, depth: number) {
    super(width, height)
    this.depth = depth
  }

  /** Maluje każdy piksel, dla którego `paint` zwróci kolor; współrzędne są już ekranowe. */
  fill(paint: (x: number, y: number) => Color | null): void {
    for (let j = 0; j < this.height; j++) {
      for (let i = 0; i < this.width; i++) {
        const color = paint(i - SPARE, j - SPARE)
        if (color !== null) this.pixels[j * this.width + i] = color
      }
    }
  }
}

export interface Shot {
  /** Ile ms minęło od wciśnięcia „Graj"; null – kamera spokojnie stoi na skarpie. */
  falling: number | null
  /** 0–1: jaka część mroku jeszcze zasłania widok, gdy ekran tytułowy się pojawia. */
  veil?: number
  /** Bez ruchu, dla osób, które tak ustawiły system: kamera stoi, a zamiast upadku zapada mrok. */
  still?: boolean
}

/** Z tym planem rusza się cały obraz; pozostałe przesuwają się tylko względem niego. */
const ANCHOR = 0.72

export class CastleView {
  private readonly width: number
  private readonly height: number
  private readonly size: number
  /** O ile większe są plamy chmur, mgły i ziemi niż na wzorcowym ekranie. */
  private readonly broad: number
  /** Ile pikseli gry ma jeden piksel zdjęcia i gdzie leży jego lewy górny róg. */
  private readonly scale: number
  private readonly left: number
  private readonly top: number
  private readonly cloud = noiseTile(64, 16, 4, 11)
  private readonly mist = noiseTile(64, 32, 4, 12)
  private readonly rough = noiseTile(16, 16, 3, 13)
  private readonly strata = noiseTile(64, 8, 3, 14)
  private readonly soil: Uint32Array
  private readonly hills: Layer
  private readonly castle: Layer
  private readonly brush: Layer
  private readonly ground: Layer
  /** Ile światła, w dziesiątych częściach, zostawia w danym miejscu mrok za napisami menu. */
  private readonly shade: Uint8Array
  /** Niebo płynie powoli, więc w każdej klatce odświeża się tylko co czwarty wiersz. */
  private readonly sky: Layer
  private turn = -1

  /** `width` i `height` obejmują już margines, który wystaje poza ekran. */
  constructor(width: number, height: number, margin: number, photo: CanvasImageSource) {
    this.width = width
    this.height = height
    const [seenWide, seenTall] = [width - margin * 2, height - margin * 2]
    this.size = seenTall / DRAFT
    this.broad = this.size / 1.1
    // Na wąskim ekranie zamek stoi pod napisem, a nie obok niego.
    const narrow = seenWide / seenTall <= 1.25
    const wide = narrow ? Math.min(seenWide, seenTall) * 1.34 : Math.min(seenWide, seenTall * 2.2)
    this.scale = wide / PHOTO.width
    this.left = margin + seenWide - wide
    this.top = margin + (narrow ? seenTall * 0.22 : Math.max(0, seenTall * 0.18 - seenWide * 0.09)) + seenTall * 0.03
    const layer = (depth: number) => new Layer(width + SPARE * 2, height + SPARE * 2, depth)
    this.hills = this.paintHills(layer(0.55))
    this.castle = this.paintCastle(layer(ANCHOR), photo)
    this.brush = this.paintBrush(layer(1))
    this.ground = this.paintGround(new Layer(width + SPARE * 2, Math.round(height * 1.55) + SPARE * 2, 1.5))
    this.soil = this.paintSoil()
    this.sky = layer(0.4)
    this.shade = Uint8Array.from({ length: width * height }, (_, i) => {
      const [x, y] = [i % width, Math.floor(i / width)]
      const aside = (x - margin) / seenWide
      return Math.ceil(clamp01(mix(0.2, 1, smooth((aside - (narrow ? -0.2 : 0.14)) / 0.3)) + grainAt(x, y, 28) * 0.1) * 10)
    })
  }

  /** Miejsce ze zdjęcia na ekranie, gdy kamera stoi prosto. */
  private spot([x, y]: Point): [number, number] {
    return [this.left + x * this.scale, this.top + y * this.scale]
  }

  private paintHills(layer: Layer): Layer {
    const { rough, broad, scale, top } = this
    layer.fill((x, y) => {
      const down = (y - top) / scale - HORIZON
      const far = (sample(rough, x * 0.35 + 90, 3) - 0.5) * 34 - (hash2(x >> 1, 41) > 0.72 ? 7 : 0)
      const near = 44 + Math.sin((x * 0.03) / broad + 1) * 13 + (sample(rough, x * 0.6, 60) - 0.5) * 14
      if (down < far) return null
      const grain = grainAt(x, y, 21)
      if (down < near) return toneOf(FAR, 0.72 - (down - far) * 0.005 + grain * 0.24)
      return toneOf(FIELD, 0.76 - (down - near) * 0.0028 + (sample(rough, (x * 0.4) / broad, (y * 2.2) / broad) - 0.5) * 0.4 + grain * 0.24)
    })
    return layer
  }

  /** Zdjęcie bez tła: w każdej kolumnie wszystko poniżej najwyższego jasnego miejsca należy do zamku albo wzgórza. */
  private paintCastle(layer: Layer, photo: CanvasImageSource): Layer {
    const { rough, broad, scale, left, top } = this
    const [wide, tall] = [Math.round(PHOTO.width * scale), Math.round(PHOTO.height * scale)]
    const canvas = document.createElement('canvas')
    canvas.width = wide
    canvas.height = tall
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(photo, 0, 0, wide, tall)
    const { data } = ctx.getImageData(0, 0, wide, tall)
    const lightAt = (i: number) => data[i] * 0.35 + data[i + 1] * 0.5 + data[i + 2] * 0.15
    const crest = Array.from({ length: wide }, (_, x) => {
      const u = x / scale
      // Tu zdjęcie rozpływa się w czerń, więc dalej stok opada już sam.
      const slope = u < 560 ? 326 + (560 - u) * 0.62 : u > 1790 ? 322 + (u - 1790) * 0.9 : Infinity
      for (let y = 0; y < tall; y++) if (y / scale > slope || (slope === Infinity && lightAt((y * wide + x) * 4) > 20)) return y
      return tall
    })
    layer.fill((x, y) => {
      const i = Math.round(x - left)
      const j = Math.round(y - top)
      const inside = Math.max(0, Math.min(wide - 1, i))
      const beyond = Math.abs(i - inside)
      if (j < crest[inside] + beyond * 0.7 + (beyond > 0 || inside / scale < 560 ? (sample(rough, x, 7) - 0.5) * 6 : 0)) return null
      const grain = grainAt(x, y, 22)
      const at = (Math.min(tall - 1, j) * wide + inside) * 4
      const [r, g, b] = [data[at], data[at + 1], data[at + 2]]
      const light = beyond > 0 ? 0 : (lightAt(at) / 190) ** 0.72
      const v = (y - top) / scale
      // Stok, którego zdjęcie prawie nie pokazuje, porastają trawa i skały.
      if (v > 330 && (light < 0.34 || g > r * 1.02)) {
        const wild = sample(rough, x / broad, y / broad)
        const deep = clamp01((v - 380) / 330)
        return wild > 0.7 && light < 0.3
          ? toneOf(ROCK, 0.5 - deep * 0.35 + grain * 0.22)
          : toneOf(GRASS, 0.42 + light * 1.1 + (wild - 0.5) * 0.6 - deep * 0.35 + grain * 0.28)
      }
      if (r > g * 1.55 && r > b * 1.7) return toneOf(BRICK, 0.1 + light * 0.95 + grain * 0.18)
      if (b > r * 0.86 && v < 260) return toneOf(SLATE, 0.06 + light * 0.86 + grain * 0.17)
      // Zachodzące słońce świeci z prawej, więc lewe skrzydło jest już w cieniu.
      return toneOf(WALL, 0.03 + light * (0.6 + (inside / wide) * 0.22) + grain * 0.19)
    })
    return layer
  }

  /** Zarośla w kanionie: ciemne kępy, które zasłaniają stopy skały. */
  private paintBrush(layer: Layer): Layer {
    const { size, scale, top } = this
    const count = Math.round(layer.width * 0.8)
    for (let i = 0; i < count; i++) {
      const far = i / count
      const y = SPARE + top + (660 + far * 330 + hash2(i, 74) * 40) * scale
      blob(layer, hash2(i, 71) * layer.width, y, (5 + hash2(i, 72) * 8) * size, BUSH, 0.62 - far * 0.25, 73 + i)
    }
    return layer
  }

  /** Krawędź skarpy pod nogami: darń, kamienie i źdźbła na tle kanionu. */
  private paintGround(layer: Layer): Layer {
    const { size, broad, rough } = this
    layer.fill((x, y) => {
      const top = this.groundAt(x)
      if (y < top) return null
      const deep = (y - top) / size
      const grain = grainAt(x, y, 23)
      const lump = sample(rough, x / broad, (y * 1.6) / broad)
      if (lump > (deep > 30 ? 0.9 : 0.84) && deep > 4) return toneOf(ROCK, 0.42 + (lump - 0.84) * 1.6 + grain * 0.3)
      return toneOf(TURF, 0.66 - Math.min(0.27, deep * 0.011) + (lump - 0.5) * 0.7 + grain * 0.36)
    })
    // Źdźbła łapią na czubkach resztkę światła.
    const blades = Math.round(layer.width * 1.5)
    for (let i = 0; i < blades; i++) {
      const x = hash2(i, 81) * layer.width
      const root = this.groundAt(x - SPARE) + SPARE + hash2(i, 82) ** 2 * 26 * size
      const tall = (3 + hash2(i, 83) ** 3 * 17) * size
      const lean = (hash2(i, 84) - 0.35) * tall * 0.7
      for (let s = 0; s < tall; s++) {
        const t = s / tall
        layer.set(Math.round(x + lean * t * t), Math.round(root - s), toneOf(TURF, 0.2 + t * 0.68 + hash2(i, 85) * 0.16))
      }
    }
    return layer
  }

  /** Gdzie na ekranie kończy się skarpa: w środku niżej, po bokach wyżej. */
  private groundAt(x: number): number {
    const { width, height, rough, size, broad } = this
    const aside = Math.abs(x / width - 0.56) * 2
    return height * 0.85 - aside ** 2.4 * height * 0.1 + (sample(rough, (x * 0.5) / broad, 120) - 0.5) * 9 * size
  }

  /** Kafel ziemi, obok której się spada: warstwy gliny, kamienie i korzenie. */
  private paintSoil(): Uint32Array {
    const { rough, strata } = this
    return Uint32Array.from({ length: TILE * TILE }, (_, i) => {
      const x = i % TILE
      const y = Math.floor(i / TILE)
      const lump = sample(rough, x, y)
      const grain = grainAt(x, y, 24)
      if (lump > 0.76) return toneOf(ROCK, 0.42 + (lump - 0.76) * 2.2 + grain * 0.25)
      return toneOf(SOIL, 0.5 + (sample(strata, x, y) - 0.5) * 0.75 + (lump - 0.5) * 0.4 + grain * 0.26)
    })
  }

  /**
   * O ile kołysze się kamera: przesunięcie w pikselach sceny i przechył w radianach. Tym ruchem przesuwa się gotowy
   * obraz, więc jest płynny, choć piksele są duże.
   */
  swayAt(time: number, still: boolean): { x: number; y: number; roll: number } {
    if (still) return { x: 0, y: 0, roll: 0 }
    // Ktoś trzyma kamerę w rękach: oddycha, przestępuje z nogi na nogę i co jakiś czas poprawia chwyt.
    const drift = (speed: number, seed: number) => wave(time * speed, seed) * 2 - 1
    const grip = Math.max(0, wave(time * 0.45, 95) - 0.72) * 3.4
    return {
      x: (drift(0.33, 91) * 8 + drift(1.15, 92) * 1.8 + drift(4.2, 96) * grip * 1.2) * this.size * ANCHOR,
      y: (drift(0.27, 93) * 5 + Math.sin(time * 1.55) * 1.3 + drift(1.4, 94) * 1.3 + drift(3.7, 98) * grip * 1.4) * this.size * ANCHOR,
      roll: drift(0.24, 100) * 0.014 + drift(1.05, 101) * 0.004,
    }
  }

  private paintSky(time: number): void {
    const { sky, width, broad, cloud, top, scale, size } = this
    const horizon = top + HORIZON * scale
    const rows = Math.min(sky.height, Math.ceil(horizon + 40 * size) + SPARE)
    for (let j = 0; j < rows; j++) {
      if (this.turn >= 0 && j % 4 !== this.turn) continue
      for (let i = 0; i < sky.width; i++) sky.pixels[j * sky.width + i] = skyAt(i - SPARE, j - SPARE, width, horizon, time, cloud, broad)
    }
    this.turn = (this.turn + 1) % 4
  }

  draw(out: PixelBuffer, time: number, { falling, veil = 0, still = false }: Shot): void {
    const { width, height, size, broad, scale, top, hills, castle, brush, ground, sky, mist, soil, shade } = this
    if (falling !== null && falling >= PLUNGE.black) {
      out.clear(BLACK)
      return
    }
    const t = falling ?? 0
    const quake = falling === null || still ? 0 : smooth(t / PLUNGE.drops) * (1 - 0.6 * smooth((t - PLUNGE.drops) / 900))
    const gone = still ? 0 : Math.max(0, t - PLUNGE.drops) / 1000
    /** Gdy ziemia zadrży, gracz patrzy pod nogi: skarpa zajmuje pół ekranu, a zamek ucieka w górę. */
    const glance = quake > 0 ? smooth(t / 950) * height : 0
    /** O ile pikseli gracz jest już niżej: spada coraz szybciej. */
    const drop = gone * gone * 330 * size + gone * 34 * size
    /** Mrok za napisami ustępuje, gdy menu znika. */
    const clear = falling === null ? 0 : smooth(t / 700)

    const jolt = (seed: number) => (wave(time * 24, seed) * 2 - 1) * quake
    const sway = this.swayAt(time, still)
    const [joltX, joltY] = [jolt(97) * 6 * size, jolt(99) * 7 * size]
    const roll = jolt(103) * 0.012 + smooth(gone / 1.1) * 0.2
    const [cos, sin] = [Math.cos(roll), Math.sin(roll)]
    const [midX, midY] = [width / 2, height / 2]

    const shift = (depth: number, rise: number) => {
      const apart = depth / ANCHOR - 1
      return [Math.round(sway.x * apart + joltX * depth), Math.round(sway.y * apart + joltY * depth - rise)] as const
    }
    const [hillX, hillY] = shift(hills.depth, glance * 0.17 + drop * 0.1)
    const [castleX, castleY] = shift(castle.depth, glance * 0.18 + drop * 0.14)
    const [brushX, brushY] = shift(brush.depth, glance * 0.22 + drop * 0.42)
    const [groundX, groundY] = shift(ground.depth, glance * 0.42 + drop)
    const lifted = glance * 0.17 + drop * 0.1
    const [skyX, skyY] = shift(0.4, lifted)
    this.paintSky(time)
    const night = falling === null ? veil : smooth((t - PLUNGE.dark + 700) / 1300)
    /** Im szybciej gracz spada, tym bardziej ziemia rozmazuje się w pionowe smugi. */
    const smear = 1 + gone * 5
    const at = (layer: Layer, x: number, y: number): Color => {
      // Przy mocnym przechyle brzeg planu ciągnie się dalej w bok, żeby nie było widać dziury.
      const i = Math.max(0, Math.min(layer.width - 1, x + SPARE))
      const j = y + SPARE
      return j < 0 || j >= layer.height ? 0 : layer.pixels[j * layer.width + i]
    }
    const { pixels } = out
    for (let py = 0; py < height; py++) {
      for (let px = 0; px < width; px++) {
        const dx = px - midX
        const dy = py - midY
        const x = Math.floor(midX + dx * cos + dy * sin)
        const y = Math.floor(midY + dy * cos - dx * sin)
        const i = py * width + px
        if (night > 0) {
          // Mrok wzbiera od dołu kłębami, jak w przejściach lochu.
          const murk = night * 2.25 - 1 + (py / height) * 0.45 * (1 - night) + (sample(mist, (px * 1.6) / broad, (py * 1.6) / broad + t * 0.12) - 0.5) * 0.7
          if (murk > hash2((px >> 1) + 900, (py >> 1) + 77)) {
            pixels[i] = murk > 0.85 ? BLACK : FOG[murk > 0.55 ? 0 : 1]
            continue
          }
        }
        const under = y - groundY
        let color = at(ground, x - groundX, under)
        if (color === 0 && under > height) {
          const wall = soil[wrap(Math.floor((y + drop * 1.4) / smear / broad)) * TILE + wrap(Math.floor((x - groundX) / broad))]
          color = gone > 0 ? dim(wall, 1 - smooth(gone / 1.5) * 0.55) : wall
        }
        if (color === 0) color = at(brush, x - brushX, y - brushY)
        if (color === 0) {
          color = at(castle, x - castleX, y - castleY)
          if (color === 0) color = at(hills, x - hillX, y - hillY)
          if (color === 0) color = at(sky, x - skyX, y - skyY) || SKY[0]
          // Fioletowa mgła stoi w kanionie i podchodzi pod mury.
          const [fx, fy] = [x - castleX, y - castleY]
          const low = ((fy - top) / scale - CANYON) / 210
          if (low > 0) {
            const [mx, my] = [fx / broad, fy / broad]
            const thick = Math.min(1, low) * 0.95 + sample(mist, mx * 0.9 + time * 5, my * 1.7) * 0.7 + sample(mist, mx * 0.5 - time * 3.2 + 70, my * 1.1 + 40) * 0.5 - 1.02
            if (thick > 0) color = blend(color, sheer(toneOf(FOG, thick * 1.7 + grainAt(fx, fy, 25) * 0.3), Math.min(0.82, 0.3 + thick)))
          }
        }
        const light = shade[i] >= 10 ? 10 : Math.ceil(shade[i] + (10 - shade[i]) * clear)
        if (light < 10) {
          const row = light << 8
          color = (0xff000000 | DIM_BLUE[row | ((color >> 16) & 255)] | DIM_GREEN[row | ((color >> 8) & 255)] | DIM_RED[row | (color & 255)]) >>> 0
        }
        pixels[i] = color
      }
    }
    /** Punkt planu na ekranie, już po przechyleniu kamery. */
    const seen = (x: number, y: number, ox: number, oy: number): [number, number] => {
      const dx = x + ox - midX
      const dy = y + oy - midY
      return [midX + dx * cos - dy * sin, midY + dy * cos + dx * sin]
    }
    /** Co jest za skarpą, tego nie widać. */
    const behind = (x: number, y: number, ox: number, oy: number): [number, number] | null => {
      const [gx, gy] = [Math.round(x + ox - groundX), Math.round(y + oy - groundY)]
      return gy > height || at(ground, gx, gy) !== 0 ? null : seen(x, y, ox, oy)
    }
    if (night < 0.5) {
      const onCastle = (p: Point) => behind(...this.spot(p), castleX, castleY)
      FIRES.forEach(([x, y, big], i) => {
        const place = onCastle([x, y])
        if (place) drawLamp(out, place, big * size * 0.8, time, 110 + i, 1 - night * 2)
      })
      FLAGS.forEach((flag, i) => {
        const place = onCastle(flag)
        if (place) drawFlag(out, place, size * 0.8, time, i)
      })
      // Kruki krążą nad basztami.
      for (let i = 0; i < 6; i++) {
        const round = time * (0.13 + hash2(i, 141) * 0.09) + hash2(i, 142) * 7
        const [cx, cy] = this.spot([1080 + hash2(i, 143) * 360, 90 + hash2(i, 144) * 60])
        const place = behind(cx + Math.cos(round) * (34 + i * 11) * size, cy + Math.sin(round) * (6 + i * 2) * size, skyX, skyY)
        if (place) drawCrow(out, place, time, i)
      }
    }
    if (falling !== null && !still) this.drawCollapse(out, t, gone, quake, (x, y) => seen(x, y, groundX, groundY))
  }

  /** Szczeliny w skarpie, pył i bryły ziemi, które lecą w dół razem z graczem. */
  private drawCollapse(out: PixelBuffer, t: number, gone: number, quake: number, seen: (x: number, y: number) => [number, number]): void {
    const { width, height, size } = this
    const grown = smooth(t / (PLUNGE.drops * 0.92))
    if (gone < 0.7) {
      // Pęknięcia rozchodzą się promieniście spod nóg; grunt widać z ukosa, więc w pionie są krótsze.
      for (let crack = 0; crack < 11; crack++) {
        const aim = (crack / 11) * Math.PI * 2 + hash2(crack, 150) * 0.4
        let way = aim
        let x = width * 0.5
        let y = height * 1.22
        const steps = Math.round((60 + hash2(crack, 152) * 90) * size * grown)
        for (let s = 0; s < steps; s++) {
          if (s % 6 === 0) way = aim + (hash2(s, 153 + crack) - 0.5) * 2.1
          x += Math.cos(way)
          y += Math.sin(way) * 0.5
          if (y < this.groundAt(x) + 1) break
          const wide = Math.ceil((1 - s / steps) * 4.5 * grown * size)
          const [px, py] = seen(x, y)
          for (let d = -wide; d <= wide; d++) {
            // Fioletowa poświata tylko na brzegu; środek szczeliny jest czarny.
            const rim = Math.abs(d) === wide
            if (rim && hash2(s, d + 160) < 0.35) continue
            out.set(Math.round(px + (Math.abs(Math.cos(aim)) > 0.7 ? 0 : d)), Math.round(py + (Math.abs(Math.cos(aim)) > 0.7 ? d * 0.6 : 0)), rim ? sheer(VIOLET, 0.6) : BLACK)
          }
        }
      }
    }
    const fade = 1 - smooth((t - PLUNGE.dark) / 800)
    if (fade <= 0) return
    // Pył bucha z pęknięć, a potem zostaje w górze.
    for (let i = 0; i < 150; i++) {
      const born = hash2(i, 161) * (PLUNGE.drops + 300)
      const age = (t - born) / 900
      if (age <= 0 || age >= 1) continue
      const x = width * (0.5 + (hash2(i, 162) - 0.5) * 1.1)
      const y = height * (0.72 + hash2(i, 166) * 0.3) - age * (24 + hash2(i, 163) * 60) * size - gone * gone * 260 * size
      const side = Math.ceil((1 - age) * 3 * size)
      const color = sheer(toneOf(SOIL, 0.55 + hash2(i, 164) * 0.4), (1 - age) * 0.85 * quake)
      for (let a = 0; a < side; a++) for (let b = 0; b < side; b++) out.set(Math.round(x + a + (hash2(i, 165) - 0.5) * age * 30), Math.round(y + b), color)
    }
    if (gone <= 0) return
    for (let i = 0; i < 26; i++) {
      // Bryły spadają razem z graczem, więc wokół niego prawie wiszą i tylko się obracają.
      const aside = (hash2(i, 171) - 0.5) * 2
      const near = 0.5 + hash2(i, 172) * 1.1
      const x = width / 2 + aside * width * (0.34 + gone * 0.24 * near)
      const y = height * (1.12 + hash2(i, 173) * 0.5) - gone * height * (0.5 + near * 0.45) + gone * gone * height * 0.13 * near
      drawEarthChunk(out, x, y, (4 + hash2(i, 174) * 9) * near * size, (hash2(i, 175) - 0.5) * 7 * gone + i, i, fade * (0.62 + near * 0.24))
    }
  }
}

/** Krzak albo kępa: kula z poszarpanym brzegiem, oświetlona z prawej. */
function blob(layer: PixelBuffer, x: number, y: number, r: number, ramp: readonly Color[], bright: number, seed: number): void {
  for (let dy = -Math.ceil(r); dy <= r; dy++) {
    for (let dx = -Math.ceil(r); dx <= r; dx++) {
      const px = Math.round(x) + dx
      const py = Math.round(y) + dy
      const ragged = hash2((px >> 1) + seed * 31, (py >> 1) + seed)
      const far = Math.hypot(dx, dy * 1.15) / r
      if (far > 0.72 + ragged * 0.3) continue
      layer.set(px, py, toneOf(ramp, bright + (dx / r) * 0.2 - (dy / r) * 0.32 + (ragged - 0.5) * 0.4))
    }
  }
}

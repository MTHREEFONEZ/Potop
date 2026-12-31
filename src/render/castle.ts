import { drawEarthChunk } from './chunks.ts'
import { dye, FRINGE, glow, Model, type Dye, type Vec } from './model.ts'
import { blend, dim, pack, sheer, tones, type Color } from './palette.ts'
import { hash2, PixelBuffer, wave } from './spray.ts'

// Ekran tytułowy: zamek w Kamieńcu Podolskim o zmierzchu, widziany ze skarpy po drugiej stronie kanionu.
// Każdy plan (niebo, wzgórza, zamek na skale, zarośla w kanionie, skarpa pod nogami) powstaje raz, na zapas
// większy od ekranu. W każdej klatce plany tylko przesuwają się względem siebie i przechylają razem z kamerą.

/** Ile pikseli plany wystają poza ekran z każdej strony: tyle zapasu ma rozkołysana kamera. Skarpa sięga głębiej, pod same nogi. */
const SPARE = 44
/** Wysokość ekranu, dla której dobrane są wszystkie wymiary. */
const DRAFT = 216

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

const STONE = dye('#d9a27c', '#8d6664', '#493650')
const OLD = dye('#c48e70', '#775558', '#3b2b47')
const PALE = dye('#f3cfae', '#b1908e', '#5e4a68')
const BRICK = dye('#e07a4c', '#a24538', '#52243a')
const SHINGLE = dye('#a8605a', '#57343f', '#281a33')
const SLATE = dye('#c08a7e', '#6b4c58', '#33253f')
const HOLE = dye('#1c1026', '#140b1e', '#0c0716')
const SPRUCE = dye('#33402c', '#1b2722', '#0f1418')
const IRON = dye('#4a3a48', '#2a1f30', '#17101f')
const WINDOW = glow('#ffc861')

// ---------- Zamek ----------

/** Odległość od oka do zamku w jego jednostkach i bok jednostki w płytkach; według niego model rozdziela kontury. */
const AWAY = 2600
const UNIT = 0.004
/** Skąd świeci zachodzące słońce: nisko, z prawej. */
const SUN: Vec = [0.86, 0.3, 0.42]
/** Miejsce na ekranie: jednostka to mniej więcej pół metra, (0, 0) leży przy drodze do bramy. */
type Point = readonly [x: number, y: number]
/** Szczyty wież, na których powiewają chorągwie, i miejsca, w których płoną ognie. */
const FLAGS: readonly Point[] = [[98, 262], [236, 246], [-87, 208]]
const FIRES: readonly (readonly [x: number, y: number, size: number])[] = [
  [-133, 54, 1.5], [-22, 60, 0.7], [70, 52, 0.9], [150, 50, 0.9], [228, 48, 0.9], [98, 128, 0.7], [236, 124, 0.7], [-295, 134, 0.7],
]

interface TowerPlan {
  x: number
  z: number
  r: number
  /** Podstawa, okap i czubek dachu. */
  from: number
  to: number
  peak: number
  sides?: number
  /** Od tej wysokości mur jest z cegły. */
  brick?: number
  wall?: Dye
  roof?: Dye
}

function tower(m: Model, { x, z, r, from, to, peak, sides = 10, brick, wall = STONE, roof = SHINGLE }: TowerPlan): void {
  const top = brick ?? to
  m.loft([{ y: from, rx: r * 1.08, rz: r * 1.08, x, z }, { y: mix(from, top, 0.4), rx: r, rz: r, x, z }, { y: top, rx: r, rz: r, x, z }], sides, wall)
  if (brick) {
    m.loft([{ y: brick, rx: r * 1.14, rz: r * 1.14, x, z }, { y: to, rx: r * 1.14, rz: r * 1.14, x, z }], sides, BRICK)
    // Strzelnice pod samym dachem.
    for (const turn of [-0.95, -0.32, 0.32, 0.95]) hole(m, x + Math.sin(turn) * r * 1.16, (brick + to) / 2 + 1, z + Math.cos(turn) * r * 1.16, 2.6, 5)
  }
  const steep = peak - to
  // Wysokie dachy są wklęsłe, jak hełmy: szerokie u dołu, a wyżej strzeliste.
  const rings = steep > r * 1.6 ? [[0, 1.36], [0.16, 1.02], [0.45, 0.55], [1, 0.04]] : [[0, 1.28], [1, 0.06]]
  m.loft(rings.map(([up, wide]) => ({ y: to + steep * up, rx: r * wide, rz: r * wide, x, z })), sides, roof)
}

function hole(m: Model, x: number, y: number, z: number, wide: number, tall: number, material: Dye = HOLE): void {
  m.patch([[x - wide, y - tall, z], [x + wide, y - tall, z], [x + wide, y + tall, z], [x - wide, y + tall, z]], material)
}

/** Mur między dwoma miejscami, o grubości `thick`, z nierówną koroną. */
function wall(m: Model, a: readonly [number, number], b: readonly [number, number], from: number, to: number, material: Dye = STONE, thick = 10, broken = 0): void {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1])
  const parts = Math.max(1, Math.round(long / 26))
  m.merged(() => {
    for (let i = 0; i < parts; i++) {
      const at = (t: number): [number, number] => [mix(a[0], b[0], t), mix(a[1], b[1], t)]
      const [x0, z0] = at(i / parts)
      const [x1, z1] = at((i + 1) / parts)
      const top = to - hash2(i, Math.round(a[0]) + 500) * broken
      m.within([(x0 + x1) / 2, (from + top) / 2, (z0 + z1) / 2], [0, -Math.atan2(z1 - z0, x1 - x0), 0], () => m.box([0, 0, 0], [long / parts + 1, top - from, thick], material))
    }
  })
}

/** Zamek od strony mostu, tak jak widać go z miasta: od wieży Karmeluka po baszty nad drogą. */
function buildCastle(m: Model): void {
  // Najdalszy plan: ruiny nowego zamku i baszty po drugiej stronie dziedzińca.
  wall(m, [272, -170], [430, -190], 98, 130, OLD, 12, 12)
  for (let i = 0; i < 5; i++) hole(m, 300 + i * 25, 110, -172, 5, 7)
  tower(m, { x: -208, z: -130, r: 20, from: 80, to: 132, peak: 150, sides: 8, roof: SLATE })
  tower(m, { x: -87, z: -160, r: 18, from: 90, to: 144, peak: 198, brick: 118 })
  tower(m, { x: 22, z: -150, r: 26, from: 90, to: 146, peak: 167, wall: PALE, roof: SLATE, sides: 12 })
  for (const [y, wide] of [[118, 17], [138, 13], [156, 9]] as const) m.loft([{ y, rx: wide, rz: wide, x: 63, z: -120, ragged: -4 }, { y: y + 28, rx: 0.8, rz: 0.8, x: 63, z: -120 }], 8, SPRUCE)
  wall(m, [-245, -100], [-40, -110], 78, 106, OLD, 8, 5)
  for (const [x, r] of [[-128, 17], [-110, 13], [-146, 12]] as const) m.ball([x, 98, -88], [r, r, r], SPRUCE, 7)

  // Dziedziniec: jasny dom przy bramie.
  m.box([-206, 88, -62], [92, 24, 34], PALE)
  m.loft([{ y: 100, rx: 70, rz: 28, x: -206, z: -62 }, { y: 113, rx: 58, rz: 4, x: -206, z: -62 }], 4, SLATE)
  for (const x of [-236, -214, -192, -172]) hole(m, x, 89, -44, 2.4, 3.4, x === -192 ? WINDOW : HOLE)

  // Wieża Karmeluka na potężnej podstawie.
  m.loft([{ y: -12, rx: 72, rz: 62, x: -296, z: -18 }, { y: 62, rx: 54, rz: 50, x: -292, z: -18 }, { y: 98, rx: 48, rz: 46, x: -292, z: -18 }], 6, OLD)
  tower(m, { x: -295, z: -20, r: 33, from: 92, to: 170, peak: 199, sides: 8, roof: SLATE })
  hole(m, -289, 142, 14, 2.6, 6)
  hole(m, -306, 118, 14, 2.4, 4, WINDOW)

  // Mur z bramą.
  wall(m, [-250, 14], [-84, 6], 26, 80, STONE, 14, 4)
  m.patch([[-144, 30, 20], [-122, 30, 20], [-122, 52, 20], [-127, 60, 20], [-133, 63, 20], [-139, 60, 20], [-144, 52, 20]], HOLE)
  m.patch([[-140, 30, 21], [-126, 30, 21], [-126, 50, 21], [-133, 57, 21], [-140, 50, 21]], glow('#d9702f'))
  for (const x of [-232, -206, -180, -104]) hole(m, x, 58, 23, 2, 4)

  // Mury górnego zamku i dwie najwyższe baszty.
  wall(m, [-40, -34], [90, -30], 62, 124, STONE, 12, 5)
  wall(m, [106, -30], [232, -34], 62, 124, STONE, 12, 6)
  for (const x of [-18, 14, 44, 134, 162, 192]) hole(m, x, 104, -22, 1.8, 4.5)
  m.box([126, 128, -30], [16, 18, 14], OLD)
  tower(m, { x: 98, z: -22, r: 24, from: 60, to: 168, peak: 240, brick: 139 })
  tower(m, { x: 236, z: -26, r: 22, from: 58, to: 158, peak: 226, brick: 132 })
  hole(m, 98, 112, 4, 2.4, 5, WINDOW)
  hole(m, 88, 86, 4, 2, 4)
  hole(m, 238, 106, -2, 2.2, 5, WINDOW)
  for (const [x, y, z] of [[98, 238, -22], [236, 224, -26], [-87, 196, -160]] as const) m.tube([[x, y, z], [x, y + 25, z]], [0.9, 0.5], IRON, { sides: 3 })

  // Niższy mur nad drogą i baszta z szerokim dachem przed bramą.
  wall(m, [40, 20], [312, 8], 14, 66, OLD, 14, 7)
  for (let x = 74; x < 300; x += 32) hole(m, x, 46, 28, 2.2, 4)
  wall(m, [304, -16], [402, -26], 34, 88, OLD, 12, 20)
  m.within([-22, 0, 46], [0, 0.42, 0], () => {
    m.box([0, 36, 0], [112, 80, 104], STONE)
    m.loft([{ y: 75, rx: 88, rz: 82 }, { y: 113, rx: 5, rz: 4 }], 4, SHINGLE)
    for (const x of [-34, 0, 34]) hole(m, x, 44, 53, 2.6, 4.5, x === 34 ? WINDOW : HOLE)
  })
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

/** Łamana przez podane punkty: wysokość dla danego `x`. */
function profile(points: readonly Point[]): (x: number) => number {
  return (x) => {
    const next = points.findIndex(([at]) => at >= x)
    if (next === 0) return points[0][1]
    if (next < 0) return points[points.length - 1][1]
    const [[ax, ay], [bx, by]] = [points[next - 1], points[next]]
    return mix(ay, by, (x - ax) / (bx - ax))
  }
}

/** Górna krawędź skały pod zamkiem i droga na moście, w jednostkach zamku. */
const CLIFF = profile([[-560, 40], [-430, 34], [-350, 14], [-300, 0], [-200, 26], [-90, 28], [20, 4], [60, 16], [310, 18], [350, 40], [470, 52], [640, 66]])
/** Gdzie trawiasty stok urywa się w pionową ścianę. */
const BREAK = profile([[-560, -20], [-330, -46], [-160, -30], [-40, -34], [60, -10], [180, -2], [330, 4], [640, 24]])
/** Most: od drogi pod basztą w prawo w dół, coraz bliżej i coraz szerszy. */
const BRIDGE = { from: [44, -4], bend: [96, -30], to: [420, -196] } as const

export interface Shot {
  /** Ile ms minęło od wciśnięcia „Graj"; null – kamera spokojnie stoi na skarpie. */
  falling: number | null
  /** 0–1: jaka część mroku jeszcze zasłania widok, gdy ekran tytułowy się pojawia. */
  veil?: number
  /** Bez ruchu, dla osób, które tak ustawiły system: kamera stoi, a zamiast upadku zapada mrok. */
  still?: boolean
}

export class CastleView {
  private readonly width: number
  private readonly height: number
  private readonly size: number
  /** Skala i początek układu zamku na ekranie. */
  private readonly scale: number
  private readonly baseX: number
  private readonly baseY: number
  private readonly cloud = noiseTile(64, 16, 4, 11)
  private readonly mist = noiseTile(64, 32, 4, 12)
  private readonly rough = noiseTile(16, 16, 3, 13)
  private readonly strata = noiseTile(64, 8, 3, 14)
  private readonly soil: Uint32Array
  private readonly hills: Layer
  private readonly castle: Layer
  private readonly brush: Layer
  private readonly ground: Layer

  constructor(width: number, height: number) {
    this.width = width
    this.height = height
    this.size = height / DRAFT
    this.scale = Math.min(0.33 * this.size, width / 1000)
    this.baseX = width * 0.5 - 4 * this.size
    this.baseY = height * 0.685
    const layer = (depth: number) => new Layer(width + SPARE * 2, height + SPARE * 2, depth)
    this.hills = this.paintHills(layer(0.55))
    this.castle = this.paintCastle(layer(0.72))
    this.brush = this.paintBrush(layer(1))
    this.ground = this.paintGround(new Layer(width + SPARE * 2, Math.round(height * 1.55) + SPARE * 2, 1.75))
    this.soil = this.paintSoil()
  }

  /** Miejsce punktu zamku na ekranie, gdy kamera stoi prosto. */
  private spot([x, y]: Point): [number, number] {
    return [this.baseX + x * this.scale, this.baseY - y * this.scale]
  }

  private paintHills(layer: Layer): Layer {
    const { rough, strata, scale, baseX, baseY } = this
    layer.fill((x, y) => {
      const u = (x - baseX) / scale
      const up = (baseY - y) / scale
      const far = 138 + (sample(rough, x * 0.35 + 90, 3) - 0.5) * 16 + (hash2(x >> 1, 41) > 0.72 ? 5 : 0)
      const near = 112 + Math.sin(u * 0.008 + 1) * 9 + (sample(rough, x * 0.6, 60) - 0.5) * 7
      if (up > far) return null
      const grain = grainAt(x, y, 21)
      if (up > near) return toneOf(FAR, 0.72 - (far - up) * 0.012 + grain * 0.24)
      // Pola ciągną się pasami, a im bliżej kanionu, tym są ciemniejsze.
      const band = sample(strata, x * 0.7, y * 2.4)
      return toneOf(FIELD, 0.78 - (near - up) * 0.0052 + (band - 0.5) * 0.5 + grain * 0.24)
    })
    return layer
  }

  private paintCastle(layer: Layer): Layer {
    const { rough, strata, scale, baseX, baseY } = this
    layer.fill((x, y) => {
      const u = (x - baseX) / scale
      const up = (baseY - y) / scale
      const rough1 = sample(rough, x, y)
      const top = CLIFF(u) + (sample(rough, x, 7) - 0.5) * 7
      if (up > top) return null
      const grain = grainAt(x, y, 22)
      const edge = BREAK(u) + (sample(rough, x * 1.3, 90) - 0.5) * 26
      if (up > edge) {
        // Droga od mostu do bramy wydeptana w trawie.
        const road = Math.abs(up - mix(27, -6, clamp01((u + 134) / 200))) < 5 && u > -146 && u < 66
        if (road) return toneOf(ROCK, 0.66 + grain * 0.2)
        return toneOf(GRASS, 0.5 + (rough1 - 0.5) * 0.7 + Math.min(0.1, (up - edge) * 0.004) + grain * 0.3)
      }
      // Wapienna ściana: poziome warstwy i pionowe rysy, w dole ginie w mroku kanionu.
      const layerTone = sample(strata, x * 0.5, y * 1.5 + rough1 * 3)
      const crack = sample(rough, x * 2.2, y * 0.35 + 40)
      const deep = (edge - up) / 210
      return toneOf(ROCK, 0.78 - deep * 0.85 + (layerTone - 0.5) * 0.75 - (crack < 0.3 ? 0.24 : 0) + grain * 0.2)
    })
    const [x, y] = [baseX + SPARE, baseY + SPARE]
    // Daleki widz: bryły zamku prawie się nie zbiegają.
    const model = new Model()
    model.begin(0, scale)
    buildCastle(model)
    const lens = { x: 0, y: 0, h: 0, fx: 0, fy: -1, focal: AWAY * scale, horizon: y, center: x }
    model.paint(layer, lens, { x: 0, y: -AWAY * UNIT, h: 0, facing: Math.PI, unit: UNIT }, { light: 0.86, sun: SUN, fringe: FRINGE })
    // Krzaki pod murami łączą zamek ze skałą.
    for (let i = 0; i < 70; i++) {
      const u = mix(-430, 430, hash2(i, 51))
      const [px, py] = this.spot([u, CLIFF(u) - 2 - hash2(i, 52) * 22])
      blob(layer, px + SPARE, py + SPARE, (3 + hash2(i, 53) * 7) * this.size * 0.8, GRASS, 0.55, 54 + i)
    }
    return layer
  }

  /** Zarośla na dnie kanionu i kamienny most. */
  private paintBrush(layer: Layer): Layer {
    const { size, height, width, rough } = this
    const [ax, ay] = this.spot(BRIDGE.from)
    const [bx, by] = this.spot(BRIDGE.bend)
    const [cx, cy] = this.spot(BRIDGE.to)
    const curve = (t: number): [number, number, number] => [
      mix(mix(ax, bx, t), mix(bx, cx, t), t), mix(mix(ay, by, t), mix(by, cy, t), t), (2.2 + t * t * 15) * size,
    ]
    // Najpierw przęsła, potem jezdnia, a na niej oba murki.
    const steps = 420
    for (let i = 0; i <= steps; i++) {
      const [x, y, wide] = curve(i / steps)
      const t = i / steps
      const deep = (14 + t * 90) * size
      const arch = Math.abs(((t * 5.2) % 1) - 0.5) * 2
      for (let d = 0; d < deep; d++) {
        const inArch = arch < 0.72 && d > wide * 0.5 + (5 + t * 10) * size * (0.4 + arch * arch)
        if (inArch) break
        const px = Math.round(x)
        const py = Math.round(y + wide * 0.45 + d)
        layer.set(px + SPARE, py + SPARE, toneOf(ROCK, 0.6 - (d / deep) * 0.6 + (sample(rough, px, py) - 0.5) * 0.4 + grainAt(px, py, 61) * 0.2))
      }
    }
    for (let i = 0; i <= steps; i++) {
      const [x, y, wide] = curve(i / steps)
      for (let d = -wide * 0.5; d <= wide * 0.5; d++) {
        const px = Math.round(x + d * 0.55)
        const py = Math.round(y + d)
        const side = Math.abs(d) > wide * 0.5 - Math.max(1, wide * 0.13)
        layer.set(px + SPARE, py + SPARE, toneOf(ROCK, (side ? 0.86 : 0.56) + grainAt(px, py, 62) * 0.26))
      }
    }
    const bushes = Math.round(width * 0.9)
    for (let i = 0; i < bushes; i++) {
      const far = i / bushes
      const x = hash2(i, 71) * (width + SPARE * 2)
      // Po bokach zarośla sięgają wyżej, w środku zostaje widok na kanion.
      const aside = Math.abs(x / (width + SPARE * 2) - 0.46) * 2
      const y = SPARE + height * mix(0.95, 1.08, far) - aside ** 2 * height * 0.13
      blob(layer, x, y, mix(5, 13, hash2(i, 72)) * size, BUSH, 0.62 - far * 0.2, 73 + i)
    }
    return layer
  }

  /** Krawędź skarpy pod nogami: darń, kamienie i źdźbła na tle kanionu. */
  private paintGround(layer: Layer): Layer {
    const { size, rough } = this
    layer.fill((x, y) => {
      const top = this.groundAt(x)
      if (y < top) return null
      const deep = (y - top) / size
      const grain = grainAt(x, y, 23)
      const lump = sample(rough, x, y * 1.6)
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
    const { width, height, rough, size } = this
    const aside = Math.abs(x / width - 0.52) * 2
    return height * 0.93 - aside ** 2.4 * height * 0.12 + (sample(rough, x * 0.5, 120) - 0.5) * 9 * size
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

  draw(out: PixelBuffer, time: number, { falling, veil = 0, still = false }: Shot): void {
    const { width, height, size, hills, castle, brush, ground, cloud, mist, soil } = this
    if (falling !== null && falling >= PLUNGE.black) {
      this.drawAbyss(out, still ? 0 : time, clamp01((falling - PLUNGE.black) / 1500))
      return
    }
    const calm = still ? 0 : 1
    const t = falling ?? 0
    const quake = falling === null || still ? 0 : smooth(t / PLUNGE.drops) * (1 - 0.6 * smooth((t - PLUNGE.drops) / 900))
    const gone = still ? 0 : Math.max(0, t - PLUNGE.drops) / 1000
    /** Gdy ziemia zadrży, gracz patrzy pod nogi: skarpa zajmuje pół ekranu, a zamek ucieka w górę. */
    const glance = quake > 0 ? smooth(t / 950) * height : 0
    /** O ile pikseli gracz jest już niżej: spada coraz szybciej. */
    const drop = gone * gone * 330 * size + gone * 34 * size

    // Ktoś trzyma kamerę w rękach: oddycha, przestępuje z nogi na nogę i co jakiś czas poprawia chwyt.
    const drift = (speed: number, seed: number) => wave(time * speed, seed) * 2 - 1
    const grip = Math.max(0, wave(time * 0.45, 95) - 0.72) * 3.4
    const jolt = (seed: number) => (wave(time * 24, seed) * 2 - 1) * quake
    const swayX = ((drift(0.33, 91) * 8 + drift(1.15, 92) * 1.8 + drift(4.2, 96) * grip * 1.5) * calm + jolt(97) * 6) * size
    const swayY = ((drift(0.27, 93) * 5 + Math.sin(time * 1.55) * 1.3 + drift(1.4, 94) * 1.3 + drift(3.7, 98) * grip * 1.8) * calm + jolt(99) * 7) * size
    const roll = (drift(0.24, 100) * 0.016 + drift(1.05, 101) * 0.004 + drift(3.1, 102) * grip * 0.004) * calm + jolt(103) * 0.012 + smooth(gone / 1.1) * 0.2
    const [cos, sin] = [Math.cos(roll), Math.sin(roll)]
    const [midX, midY] = [width / 2, height / 2]

    const shift = (layer: Layer, rise: number) => [Math.round(swayX * layer.depth), Math.round(swayY * layer.depth - rise)] as const
    const [hillX, hillY] = shift(hills, glance * 0.17 + drop * 0.1)
    const [castleX, castleY] = shift(castle, glance * 0.18 + drop * 0.14)
    const [brushX, brushY] = shift(brush, glance * 0.22 + drop * 0.42)
    const [groundX, groundY] = shift(ground, glance * 0.42 + drop)
    const lifted = glance * 0.17 + drop * 0.1
    const horizon = this.baseY - 128 * this.scale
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
          const murk = night * 2.25 - 1 + (py / height) * 0.45 * (1 - night) + (sample(mist, px * 1.6, py * 1.6 + t * 0.12) - 0.5) * 0.7
          if (murk > hash2((px >> 1) + 900, (py >> 1) + 77)) {
            pixels[i] = murk > 0.85 ? BLACK : FOG[murk > 0.55 ? 0 : 1]
            continue
          }
        }
        const under = y - groundY
        let color = at(ground, x - groundX, under)
        if (color === 0 && under > height) {
          const wall = soil[wrap(Math.floor((y + drop * 1.4) / smear)) * TILE + wrap(x - groundX)]
          color = gone > 0 ? dim(wall, 1 - smooth(gone / 1.5) * 0.55) : wall
        }
        if (color === 0) color = at(brush, x - brushX, y - brushY)
        if (color === 0) {
          color = at(castle, x - castleX, y - castleY)
          if (color === 0) color = at(hills, x - hillX, y - hillY)
          if (color === 0) color = this.skyAt(x - swayX * 0.4, y - swayY * 0.4 + lifted, horizon, time, cloud)
          // Fioletowa mgła stoi w kanionie i podchodzi pod skałę.
          const low = (y - castleY - this.baseY - 8 * size) / (46 * size)
          if (low > 0) {
            const [fx, fy] = [x - castleX, y - castleY]
            const thick = Math.min(1, low) * 0.95 + sample(mist, fx * 0.9 + time * 5, fy * 1.7) * 0.7 + sample(mist, fx * 0.5 - time * 3.2 + 70, fy * 1.1 + 40) * 0.5 - 1.02
            if (thick > 0) color = blend(color, sheer(toneOf(FOG, thick * 1.7 + grainAt(fx, fy, 25) * 0.3), Math.min(0.82, 0.3 + thick)))
          }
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
      this.drawFires(out, time, (p, plane) => behind(...this.spot(p), plane === 'castle' ? castleX : brushX, plane === 'castle' ? castleY : brushY), 1 - night * 2)
      this.drawFlags(out, time, (p) => behind(...this.spot(p), castleX, castleY))
      this.drawCrows(out, time, (x, y) => behind(x, y, swayX * 0.5, swayY * 0.5 - lifted))
    }
    if (falling !== null && !still) this.drawCollapse(out, t, gone, quake, (x, y) => seen(x, y, groundX, groundY))
  }

  private skyAt(x: number, y: number, horizon: number, time: number, cloud: Float32Array): Color {
    const up = clamp01((horizon - y) / (horizon + 10))
    const grain = grainAt(x | 0, y | 0, 26)
    // Zachód jest po prawej, więc tam niebo świeci dłużej.
    const west = (x / this.width - 0.5) * 0.16
    const day = (1 - up) ** 1.9 * 0.92 + west * (1 - up)
    const high = sample(cloud, x * 0.62 + time * 1.5, y * 1.15) * 0.65 + sample(cloud, x * 0.34 - time * 0.7 + 60, y * 0.8 + 30) * 0.5
    const veil = clamp01((high - 0.55) * 2.4)
    // Chmury są ciemne, ale od spodu, tuż nad horyzontem, łapią żar.
    const lit = veil > 0.05 && veil < 0.32 ? 0.13 * (1 - up) : 0
    return toneOf(SKY, day * (1 - veil * 0.52) + lit + grain * 0.075)
  }

  private drawFires(out: PixelBuffer, time: number, seen: (p: Point, plane: 'castle' | 'brush') => [number, number] | null, power: number): void {
    const { size } = this
    const lamp = (at: [number, number] | null, big: number, seed: number) => {
      if (!at) return
      const [x, y] = at
      const flicker = 0.75 + wave(time * 7, seed) * 0.5
      const reach = 11 * big * size * (0.9 + flicker * 0.15)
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
    FIRES.forEach(([x, y, big], i) => lamp(seen([x, y], 'castle'), big, 110 + i))
    // Pochodnie wzdłuż mostu.
    const { from, bend, to } = BRIDGE
    for (const [i, t] of [0.16, 0.3, 0.44, 0.58, 0.72, 0.86].entries()) {
      const x = mix(mix(from[0], bend[0], t), mix(bend[0], to[0], t), t)
      const y = mix(mix(from[1], bend[1], t), mix(bend[1], to[1], t), t)
      lamp(seen([x - t * 14, y + 8 + t * 30], 'brush'), 0.6 + t * 0.5, 130 + i)
    }
  }

  private drawFlags(out: PixelBuffer, time: number, seen: (p: Point) => [number, number] | null): void {
    const long = Math.max(4, Math.round(9 * this.size))
    for (const [i, flag] of FLAGS.entries()) {
      const place = seen(flag)
      if (!place) continue
      const [x, y] = place
      for (let d = 0; d < 9 * this.size; d++) out.set(Math.round(x), Math.round(y + d), CROW)
      for (let s = 0; s < long; s++) {
        const lift = Math.sin(time * 6 - s * 0.75 + i) * (s / long) * 1.6
        const tall = Math.max(1, Math.round((1 - (s / long) * 0.7) * 3.4 * this.size))
        for (let d = 0; d < tall; d++) out.set(Math.round(x + 1 + s), Math.round(y + lift + d), pack(d === 0 ? '#d9434d' : '#7c2036'))
      }
    }
  }

  /** Kruki krążą nad basztami. */
  private drawCrows(out: PixelBuffer, time: number, seen: (x: number, y: number) => [number, number] | null): void {
    for (let i = 0; i < 6; i++) {
      const round = time * (0.13 + hash2(i, 141) * 0.09) + hash2(i, 142) * 7
      const [cx, cy] = this.spot([120 + hash2(i, 143) * 90, 232 + hash2(i, 144) * 50])
      const place = seen(cx + Math.cos(round) * (40 + i * 13) * this.size, cy + Math.sin(round) * (7 + i * 2) * this.size)
      if (!place) continue
      const [x, y] = place
      const flap = Math.sin(time * (7 + i) + i * 2)
      const wing = i % 3 === 0 ? 3 : 2
      for (let s = -wing; s <= wing; s++) out.set(Math.round(x + s), Math.round(y - Math.abs(s) * flap * 0.7), CROW)
    }
  }

  /** Dno upadku: mrok z ledwie widoczną mgłą i pyłem, który wciąż opada. */
  private drawAbyss(out: PixelBuffer, time: number, risen: number): void {
    const { width, height, mist, size } = this
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const haze = sample(mist, x * 0.7 + time * 4, y * 1.1 - time * 9) * 0.6 + sample(mist, x * 0.45 - time * 3 + 80, y * 0.7 - time * 5) * 0.5 - 0.62
        out.pixels[y * width + x] = haze > 0.35 - risen * 0.33 + hash2((x >> 1) + 31, (y >> 1) + 17) * 0.3 ? FOG[0] : BLACK
      }
    }
    for (let i = 0; i < 46; i++) {
      const y = (hash2(i, 181) * height + time * (5 + hash2(i, 182) * 16) * size) % height
      const x = hash2(i, 183) * width + Math.sin(time * 0.6 + i) * 4
      out.set(Math.round(x), Math.round(y), sheer(SOIL[7], (0.25 + hash2(i, 184) * 0.45) * risen))
    }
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

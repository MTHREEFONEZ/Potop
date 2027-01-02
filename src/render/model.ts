import { dim, pack, sheer, type Color } from './palette.ts'
import { hash2, type Surface } from './spray.ts'

// Modele 3D z kilkuset ścianek, malowane wprost na siatce pikseli gry. Wyglądają jak
// rysunek, który się rusza: płaskie plamy, ziarno sprayu i kontur kreślony od ręki,
// który co chwilę odrobinę drga, jakby ktoś rysował klatkę od nowa.
//
// Układ postaci: x w prawo (patrząc na nią z przodu), y w górę, z do przodu.

export type Vec = readonly [number, number, number]

/** Materiał: odcienie od najgłębszego cienia do światła. */
export interface Dye {
  tones: readonly Color[]
  /** Świeci samo: nie gaśnie w ciemności i nie ma cieni. */
  glows?: boolean
}

/** Materiał z trzech kolorów: światło, kolor własny i cień. Najgłębszy cień robi się sam. */
export const dye = (light: string, base: string, shade: string): Dye => dyeOf([pack(light), pack(base), pack(shade)])
export const dyeOf = ([light, base, shade]: readonly [Color, Color, Color]): Dye => ({ tones: [dim(shade, 0.62), shade, base, light] })
export const glow = (color: string): Dye => ({ tones: Array<Color>(TONES).fill(pack(color)), glows: true })
/** Kolor, który nie zmienia się od światła: źrenice, tatuaże, wzory. */
export const flat = (color: string): Dye => ({ tones: Array<Color>(TONES).fill(pack(color)) })

const TONES = 4
/** Od jakiej jasności zaczyna się kolejny odcień. */
const STEPS = [0.25, 0.5, 0.8] as const
/** Trafiony potwór cały błyska. */
const FLASH: Dye = { tones: ['#d95763', '#ffb0a8', '#ffe4dc', '#ffffff'].map(pack), glows: true }

/** Tyle razy na sekundę postać jest rysowana od nowa. */
export const SKETCH_FPS = 8
const CONTOUR = pack('#150d29')
/** Rozjechany druk: błękit z lewej i róż z prawej strony sylwetki. */
export const FRINGE = [pack('#4d49b8'), pack('#a83a78')] as const
/** Światło pada z prawej, z góry i od widza: tam gracz trzyma świecę. */
const SUN: Vec = [0.5, 0.56, 0.66]
/** Bliżej oka niczego nie widać. */
const NEAR = 0.045
/** O tyle płytek muszą się różnić głębokością dwie części, żeby dzielił je pełny kontur. */
const GAP = 0.012

/** Ziarno sprayu: kwadraty 2 × 2 piksele o różnej jasności. */
const NOISE = Float32Array.from({ length: 4096 }, (_, i) => hash2(i & 63, i >> 6) - 0.5)
const noiseAt = (x: number, y: number): number => NOISE[(((y >> 1) & 63) << 6) | ((x >> 1) & 63)]

// ---------- Wektory ----------

export const add = (a: Vec, b: Vec, times = 1): Vec => [a[0] + b[0] * times, a[1] + b[1] * times, a[2] + b[2] * times]
const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
export const unit = (a: Vec): Vec => {
  const long = Math.sqrt(dot(a, a)) || 1
  return [a[0] / long, a[1] / long, a[2] / long]
}
export const between = (a: Vec, b: Vec, t: number): Vec => add(a, sub(b, a), t)

/** Łokieć albo kolano: gdzie wypada staw, gdy ręka sięga z `from` do `to`; `out` mówi, w którą stronę odstaje. */
export function jointOf(from: Vec, to: Vec, upper: number, lower: number, out: Vec): Vec {
  const way = sub(to, from)
  const far = Math.min(Math.sqrt(dot(way, way)) || 0.01, (upper + lower) * 0.995)
  const along = unit(way)
  const reach = (upper * upper - lower * lower + far * far) / (2 * far)
  const aside = unit(add(out, along, -dot(out, along)))
  return add(add(from, along, reach), aside, Math.sqrt(Math.max(0, upper * upper - reach * reach)))
}

/** Poziomy przekrój bryły: wielokąt wpisany w elipsę. */
export interface Ring {
  y: number
  rx: number
  rz: number
  x?: number
  z?: number
  /** Co drugi róg jest o tyle bliżej środka (część promienia): fałdy materiału. */
  folds?: number
  /** Co drugi róg jest o tyle wyżej: postrzępiony brzeg. */
  ragged?: number
}

/** Punkt na przodzie bryły z przekrojów, odrobinę nad jej powierzchnią. */
export function onFront(rings: readonly Ring[], lift = 0.45): (x: number, y: number) => Vec {
  return (x, y) => {
    const next = Math.max(1, rings.findIndex((ring) => ring.y >= y))
    const [a, b] = [rings[next - 1], rings[next]]
    const t = Math.max(0, Math.min(1, (y - a.y) / (b.y - a.y)))
    const mix = (from = 0, to = 0) => from + (to - from) * t
    const across = Math.min(0.98, Math.abs(x - mix(a.x, b.x)) / mix(a.rx, b.rx))
    return [x, y, mix(a.z, b.z) + mix(a.rz, b.rz) * Math.sqrt(1 - across * across) + lift]
  }
}

/** Oczy widza: miejsce w lochu, kierunek patrzenia i rzut na ekran. */
export interface Lens {
  x: number
  y: number
  h: number
  fx: number
  fy: number
  focal: number
  horizon: number
  center: number
}

/** Gdzie i jak stoi model. */
export interface Placement {
  x: number
  y: number
  /** Wysokość stóp nad podłogą. */
  h?: number
  /** Kierunek, w który model jest zwrócony przodem (0 = północ, rośnie w prawo). */
  facing: number
  /** Bok jednostki modelu w płytkach lochu. */
  unit: number
  /** Przewrót na bok, w radianach. */
  turn?: number
  /** Rozciągnięcie w poziomie i w pionie. */
  stretch?: readonly [number, number]
}

export interface RenderOptions {
  /** 0–1: w słabym świetle kolory ciemnieją. */
  light?: number
  /** 0–1: jaka część ziaren jest w ogóle rysowana (rozsypywanie się w pył). */
  solid?: number
  /** 0–1: jak mocno model kryje to, co jest za nim (duchy prześwitują). */
  sheerness?: number
  hurt?: boolean
  /** Skąd pada światło: w prawo, w górę i od widza. */
  sun?: Vec
  /** Kolorowe brzegi sylwetki: z lewej i z prawej. */
  fringe?: readonly [Color, Color]
  /** Czy punkt w tej odległości od oka jest odsłonięty (mury zasłaniają modele). */
  visible?: (x: number, y: number, z: number) => boolean
}

/** Miejsce punktu modelu na ekranie. */
export interface Spot {
  x: number
  y: number
  z: number
  /** Ile pikseli ma tam jednostka modelu. */
  scale: number
}

// Układ współrzędnych części: trzy osie i początek, zapisane po kolei.
type Frame = readonly [Vec, Vec, Vec, Vec]
const WHOLE: Frame = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [0, 0, 0]]
const place = ([x, y, z, o]: Frame, p: Vec): Vec => add(add(add(o, x, p[0]), y, p[1]), z, p[2])

const FACE = 6

/**
 * Model lepiony od nowa w każdej klatce rysunku. Każda bryła to osobna część:
 * tam, gdzie części się stykają, biegnie cienka linia, a tam, gdzie jedna zasłania drugą – kontur.
 */
export class Model {
  private readonly corners: number[] = []
  /** Po `FACE` liczb na ściankę: cztery rogi (trójkąt powtarza ostatni), materiał i część (ujemna – widać ją z obu stron). */
  private readonly faces: number[] = []
  private readonly dyes: Dye[] = []
  private readonly shines: { at: Vec; radius: number; color: Color }[] = []
  /** Czy model jest na tyle duży, że drobiazgi będą czytelne; inaczej zlałyby się w szum. */
  detailed = true
  private frame: Frame = WHOLE
  private readonly kept: Frame[] = []
  private part = 0
  private joined = false
  private boil = 0
  private thin = 0
  private shake = 0

  // Obraz modelu: dla każdego piksela odwrotność odległości, kolor i część.
  private width = 0
  private height = 0
  private left = 0
  private top = 0
  private near = new Float32Array(0)
  private shown = new Uint32Array(0)
  private parts = new Uint16Array(0)

  // Rogi po rzucie: w prawo, w górę i w głąb od oka, a potem miejsce na ekranie.
  private spots = new Float32Array(0)
  private lens: Lens = { x: 0, y: 0, h: 0, fx: 0, fy: -1, focal: 1, horizon: 0, center: 0 }
  private sun = SUN
  private placement: Placement = { x: 0, y: 0, facing: 0, unit: 1 }

  /** Czysty stół. `scale` to wielkość jednostki na ekranie: nic nie może być cieńsze od piksela. */
  begin(time: number, scale: number): void {
    this.corners.length = 0
    this.faces.length = 0
    this.dyes.length = 0
    this.shines.length = 0
    this.frame = WHOLE
    this.kept.length = 0
    this.detailed = scale > 1
    this.part = 0
    this.boil = Math.floor(time * SKETCH_FPS) % 4
    this.thin = 0.5 / scale
    this.shake = Math.min(0.5, 0.36 * scale) / scale
  }

  // ---------- Lepienie ----------

  /** Rysuje w układzie przesuniętym i obróconym: pochylenie, obrót w bok i przechył, w radianach. */
  within(origin: Vec, [pitch, yaw, roll]: Vec, draw: () => void): void {
    const [cp, sp, cy, sy, cr, sr] = [Math.cos(pitch), Math.sin(pitch), Math.cos(yaw), Math.sin(yaw), Math.cos(roll), Math.sin(roll)]
    this.inside(origin, [cy * cr + sy * sp * sr, cp * sr, -sy * cr + cy * sp * sr], [-cy * sr + sy * sp * cr, cp * cr, sy * sr + cy * sp * cr], [sy * cp, -sp, cy * cp], draw)
  }

  /** Jak `within`, ale układ zostaje aż do `leave`. */
  enter(origin: Vec, turns: Vec): void {
    const outer = this.frame
    let inner = outer
    this.within(origin, turns, () => (inner = this.frame))
    this.kept.push(outer)
    this.frame = inner
  }

  /** Zgięcie wokół punktu `pivot`, które trwa aż do `leave`. */
  hinge(pivot: Vec, turns: Vec): void {
    this.enter(pivot, turns)
    this.within([-pivot[0], -pivot[1], -pivot[2]], [0, 0, 0], () => (this.kept[this.kept.length] = this.frame))
    this.frame = this.kept.pop()!
  }

  leave(): void {
    this.frame = this.kept.pop()!
  }

  /** Punkt bieżącego układu zapisany w układzie całego modelu. */
  at(p: Vec): Vec {
    return place(this.frame, p)
  }

  /** Rysuje w układzie, w którym `up` jest osią y – np. wzdłuż ostrza – a z patrzy mniej więcej w stronę `front`. */
  along(origin: Vec, up: Vec, front: Vec, draw: () => void, size = 1): void {
    const y = unit(up)
    const x = unit(cross(y, front))
    const sized = (axis: Vec): Vec => [axis[0] * size, axis[1] * size, axis[2] * size]
    this.inside(origin, sized(x), sized(y), sized(cross(x, y)), draw)
  }

  /** Zgina wszystko, co powstanie w środku, wokół punktu `pivot`; współrzędne zostają te same. */
  bent([x, y, z]: Vec, turns: Vec, draw: () => void): void {
    this.within([x, y, z], turns, () => this.within([-x, -y, -z], [0, 0, 0], draw))
  }

  private inside(origin: Vec, x: Vec, y: Vec, z: Vec, draw: () => void): void {
    const outer = this.frame
    const turned = (axis: Vec): Vec => sub(place(outer, axis), outer[3])
    this.frame = [turned(x), turned(y), turned(z), place(outer, origin)]
    draw()
    this.frame = outer
  }

  /** Wszystko, co powstanie w środku, to jedna część: bez linii pomiędzy bryłami. */
  merged(draw: () => void): void {
    this.part++
    this.joined = true
    draw()
    this.joined = false
  }

  private begun(material: Dye): number {
    if (!this.joined) this.part++
    this.dyes.push(material)
    return this.dyes.length - 1
  }

  private corner(p: Vec): number {
    const [x, y, z] = place(this.frame, p)
    // Drganie zależy tylko od miejsca, więc ścianki o wspólnym rogu nigdy się nie rozchodzą.
    const spot = Math.round(p[0] * 5) * 4099 + Math.round(p[1] * 5) * 31 + Math.round(p[2] * 5)
    const { shake, boil } = this
    this.corners.push(x + (hash2(spot, boil) - 0.5) * shake, y + (hash2(spot, boil + 71) - 0.5) * shake, z)
    return this.corners.length / 3 - 1
  }

  private face(a: number, b: number, c: number, d: number, material: number, both: boolean): void {
    this.faces.push(a, b, c, d, material, both ? -this.part : this.part)
  }

  /** Bryła z poziomych przekrojów. `gap` zostawia z przodu otwór o takiej połowie kąta. */
  loft(rings: readonly Ring[], sides: number, material: Dye, { gap = 0, capped = gap === 0 }: { gap?: number; capped?: boolean } = {}): void {
    const ink = this.begun(material)
    const both = gap > 0 || !capped
    const step = (Math.PI * 2) / sides
    const rows = rings.map(({ y, rx, rz, x = 0, z = 0, folds = 0, ragged = 0 }) =>
      Array.from({ length: sides }, (_, i) => {
        const angle = (i - 0.5) * step
        const near = i % 2 ? 1 - folds : 1
        return this.corner([x + Math.sin(angle) * rx * near, y + (i % 2 ? ragged : 0), z + Math.cos(angle) * rz * near])
      }),
    )
    for (let row = 1; row < rows.length; row++) {
      const [low, high] = [rows[row - 1], rows[row]]
      for (let i = 0; i < sides; i++) {
        const middle = Math.min(i, sides - i) * step
        if (middle < gap) continue
        const next = (i + 1) % sides
        this.face(low[i], low[next], high[next], high[i], ink, both)
      }
    }
    if (!capped) return
    for (const [row, ring, up] of [[rows[0], rings[0], false], [rows[rows.length - 1], rings[rings.length - 1], true]] as const) {
      const middle = this.corner([ring.x ?? 0, ring.y, ring.z ?? 0])
      for (let i = 0; i < sides; i++) {
        const next = (i + 1) % sides
        if (up) this.face(row[i], row[next], middle, middle, ink, false)
        else this.face(row[next], row[i], middle, middle, ink, false)
      }
    }
  }

  /** Rura przez kolejne punkty. Promień może być parą: szerokość i grubość, a `front` to wtedy strona, w którą zwrócony jest płaski bok. */
  tube(points: readonly Vec[], radii: readonly (number | readonly [number, number])[], material: Dye, { sides = 5, front = [0, 0, 1], closed = false }: { sides?: number; front?: Vec; closed?: boolean } = {}): void {
    const ink = this.begun(material)
    const last = points.length - 1
    const rows = points.map((point, i) => {
      const before = closed ? points[(i + last) % points.length] : points[Math.max(0, i - 1)]
      const after = closed ? points[(i + 1) % points.length] : points[Math.min(last, i + 1)]
      const way = unit(sub(after, before))
      const lean: Vec = Math.abs(dot(way, unit(front))) > 0.93 ? [0, 1, 0.3] : front
      const wide = unit(cross(way, lean))
      const deep = cross(wide, way)
      const radius = radii[Math.min(i, radii.length - 1)]
      const [a, b] = typeof radius === 'number' ? [radius, radius] : radius
      const [ra, rb] = [Math.max(a, this.thin), Math.max(b, this.thin * 0.7)]
      return Array.from({ length: sides }, (_, k) => {
        const angle = ((k + 0.5) / sides) * Math.PI * 2
        return this.corner(add(add(point, wide, Math.cos(angle) * ra), deep, Math.sin(angle) * rb))
      })
    })
    const count = closed ? points.length : last
    for (let row = 0; row < count; row++) {
      const [low, high] = [rows[row], rows[(row + 1) % rows.length]]
      for (let k = 0; k < sides; k++) {
        const next = (k + 1) % sides
        this.face(low[next], low[k], high[k], high[next], ink, false)
      }
    }
    if (closed) return
    const [first, end] = [rows[0], rows[last]]
    for (let k = 1; k + 1 < sides; k++) {
      this.face(first[0], first[k], first[k + 1], first[k + 1], ink, false)
      this.face(end[0], end[k + 1], end[k], end[k], ink, false)
    }
  }

  /** Kanciasta kula. */
  ball([x, y, z]: Vec, [rx, ry, rz]: Vec, material: Dye, sides = 6): void {
    const wide = Math.max(this.thin, rx)
    const rows = [[-0.95, 0.36], [-0.5, 0.9], [0.18, 1], [0.72, 0.7], [0.97, 0.26]]
    this.loft(rows.map(([up, out]) => ({ y: y + up * ry, rx: wide * out, rz: Math.max(this.thin, rz) * out, x, z })), sides, material)
  }

  /** Skrzynka; `top` zwęża ją ku górze. */
  box([x, y, z]: Vec, [wide, tall, deep]: Vec, material: Dye, top = 1): void {
    const corner = Math.SQRT1_2
    this.loft([{ y: y - tall / 2, rx: wide * corner, rz: deep * corner, x, z }, { y: y + tall / 2, rx: wide * corner * top, rz: deep * corner * top, x, z }], 4, material)
  }

  /** Wstęga między dwiema liniami: materiał, pióro, poła płaszcza. Widać ją z obu stron. */
  ribbon(left: readonly Vec[], right: readonly Vec[], material: Dye): void {
    const ink = this.begun(material)
    const a = left.map((p) => this.corner(p))
    const b = right.map((p) => this.corner(p))
    for (let i = 1; i < a.length; i++) this.face(a[i - 1], b[i - 1], b[i], a[i], ink, true)
  }

  /** Płaska łata z wypukłego wielokąta: oko, brosza, wzór na stroju. */
  patch(points: readonly Vec[], material: Dye): void {
    const ink = this.begun(material)
    const spots = points.map((p) => this.corner(p))
    for (let i = 1; i + 1 < spots.length; i += 2) this.face(spots[0], spots[i], spots[i + 1], spots[Math.min(i + 2, spots.length - 1)], ink, true)
  }

  /** Poświata z rozproszonych ziaren sprayu wokół czegoś, co świeci samo. */
  shine(p: Vec, radius: number, color: Color): void {
    this.shines.push({ at: place(this.frame, p), radius, color })
  }

  /**
   * Rozrywa gotowy model: `rip` dostaje środek każdej bryły i jej numer, a oddaje jej nowy kształt
   * i miejsce (w układzie całego modelu) albo null, gdy bryła zostaje cała.
   */
  tear(rip: (middle: Vec, part: number) => ((p: Vec) => Vec) | null): void {
    const { corners, faces } = this
    const owned = new Map<number, Set<number>>()
    for (let at = 0; at < faces.length; at += FACE) {
      const part = Math.abs(faces[at + 5])
      let own = owned.get(part)
      if (!own) owned.set(part, (own = new Set()))
      for (let n = 0; n < 4; n++) own.add(faces[at + n])
    }
    for (const [part, own] of owned) {
      let middle: Vec = [0, 0, 0]
      for (const i of own) middle = add(middle, [corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]], 1 / own.size)
      const move = rip(middle, part)
      if (!move) continue
      for (const i of own) {
        const [x, y, z] = move([corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]])
        corners[i * 3] = x
        corners[i * 3 + 1] = y
        corners[i * 3 + 2] = z
      }
    }
  }

  /** Zanurza gotowy model: co jest niżej niż `level`, ginie pod wodą. */
  sink(level: number): void {
    const { corners, faces } = this
    const old = faces.splice(0)
    for (let at = 0; at < old.length; at += FACE) {
      const ring = old.slice(at, at + FACE)
      if (ring.slice(0, 4).some((i) => corners[i * 3 + 1] > level)) faces.push(...ring)
    }
    for (let i = 1; i < corners.length; i += 3) corners[i] = Math.max(level, corners[i])
  }

  /**
   * Przecina gotowy model płaszczyzną: pionową (`axis` 0, prawa strona od lewej) albo poziomą (1, góra od dołu).
   * Obie połowy stają się osobnymi bryłami, a przekrój wypełnia `inside`. Potem można je rozsunąć przez `tear`.
   */
  slice(axis: 0 | 1, at: number, inside: Dye): void {
    const { corners, faces } = this
    const old = faces.splice(0)
    const point = (i: number): Vec => [corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2]]
    /** Ta sama krawędź przecina się zawsze w tym samym miejscu, a róg należy tylko do jednej z połów. */
    const copies = new Map<string, number>()
    const own = (p: Vec, key: string): number => {
      let index = copies.get(key)
      if (index === undefined) {
        corners.push(...p)
        copies.set(key, (index = corners.length / 3 - 1))
      }
      return index
    }
    const shift = this.part + 1
    const rims = new Map<number, Vec[]>()
    for (let f = 0; f < old.length; f += FACE) {
      const ring = [...new Set(old.slice(f, f + 4))]
      const [material, part] = [old[f + 4], old[f + 5]]
      const id = Math.abs(part)
      for (const upper of [false, true]) {
        const name = upper ? id + shift : id
        const kept: number[] = []
        ring.forEach((i, n) => {
          const j = ring[(n + 1) % ring.length]
          const [p, q] = [point(i), point(j)]
          const inP = p[axis] >= at === upper
          const inQ = q[axis] >= at === upper
          if (inP) kept.push(upper ? own(p, `${i}|${id}`) : i)
          if (inP === inQ) return
          const edge = between(p, q, (at - p[axis]) / (q[axis] - p[axis]))
          kept.push(own(edge, `${Math.min(i, j)}-${Math.max(i, j)}|${name}`))
          if (!upper) rims.set(id, [...(rims.get(id) ?? []), edge])
        })
        for (let n = 1; n + 1 < kept.length; n += 2) faces.push(kept[0], kept[n], kept[n + 1], kept[Math.min(n + 2, kept.length - 1)], material, part < 0 ? -name : name)
      }
    }
    this.dyes.push(inside)
    const ink = this.dyes.length - 1
    const other = axis === 0 ? 1 : 0
    for (const [id, rim] of rims) {
      if (rim.length < 6) continue
      // Bryły są wypukłe, więc przekrój to punkty ułożone po kolei dookoła środka.
      const middle = rim.reduce((sum, p) => add(sum, p, 1 / rim.length), [0, 0, 0] as Vec)
      const around = [...rim].sort((a, b) => Math.atan2(a[2] - middle[2], a[other] - middle[other]) - Math.atan2(b[2] - middle[2], b[other] - middle[other]))
      for (const name of [id, id + shift]) {
        const spots = around.map((p) => corners.push(...p) / 3 - 1)
        for (let n = 1; n + 1 < spots.length; n += 2) faces.push(spots[0], spots[n], spots[n + 1], spots[Math.min(n + 2, spots.length - 1)], ink, -name)
      }
    }
    this.part = shift * 2
  }

  // ---------- Malowanie ----------

  /** Miejsce na ekranie punktu zapisanego w układzie całego modelu, po ostatnim `paint`. */
  spotOf(p: Vec): Spot {
    const { lens, placement } = this
    const [side, up, z] = this.seen(p[0], p[1], p[2])
    const scale = lens.focal / Math.max(NEAR, z)
    return { x: lens.center + side * scale, y: lens.horizon - up * scale, z, scale: scale * placement.unit }
  }

  /** Czy model zasłania punkt odległy o `z`. */
  hides(x: number, y: number, z: number): boolean {
    const column = x - this.left
    const row = y - this.top
    return column >= 0 && row >= 0 && column < this.width && row < this.height && this.near[row * this.width + column] * z > 1.01
  }

  private seen(x: number, y: number, z: number): [number, number, number] {
    const { lens } = this
    const { facing, unit: size, turn = 0, stretch = [1, 1], h = 0 } = this.placement
    const sx = x * stretch[0]
    const sy = y * stretch[1]
    const across = (sx * Math.cos(turn) - sy * Math.sin(turn)) * size
    const up = (sx * Math.sin(turn) + sy * Math.cos(turn)) * size
    const deep = z * size
    const [cos, sin] = [Math.cos(facing), Math.sin(facing)]
    const wx = this.placement.x - across * cos + deep * sin - lens.x
    const wy = this.placement.y - across * sin - deep * cos - lens.y
    return [wy * lens.fx - wx * lens.fy, up + h - lens.h, wx * lens.fx + wy * lens.fy]
  }

  /** Rzuca model na ekran i maluje go na `target`. */
  paint(target: Surface, lens: Lens, placement: Placement, { light = 1, solid = 1, sheerness = 1, hurt = false, sun = SUN, fringe, visible }: RenderOptions = {}): void {
    this.lens = lens
    this.placement = placement
    this.sun = unit(sun)
    const count = this.corners.length / 3
    if (this.spots.length < count * 3) this.spots = new Float32Array(count * 3 + 300)
    const { corners, spots, faces } = this
    let [left, right, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity]
    for (let i = 0; i < count; i++) {
      const [side, up, z] = this.seen(corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2])
      spots[i * 3] = side
      spots[i * 3 + 1] = up
      spots[i * 3 + 2] = z
      const scale = lens.focal / Math.max(NEAR, z)
      const x = lens.center + side * scale
      const y = lens.horizon - up * scale
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
    this.left = Math.max(target.minX, Math.floor(left) - 2)
    this.top = Math.max(target.minY, Math.floor(top) - 2)
    this.width = Math.min(target.maxX, Math.ceil(right) + 3) - this.left
    this.height = Math.min(target.maxY, Math.ceil(bottom) + 3) - this.top
    if (!(this.width > 0 && this.height > 0)) {
      this.width = 0
      return
    }
    const size = this.width * this.height
    if (this.near.length < size) {
      this.near = new Float32Array(size)
      this.shown = new Uint32Array(size)
      this.parts = new Uint16Array(size)
    } else {
      this.near.fill(0, 0, size)
      this.parts.fill(0, 0, size)
    }

    // Kolory przygaszone do tutejszego światła, po `TONES` na materiał.
    const level = Math.round(Math.max(0, Math.min(1, light)) * 14) / 14
    const colors = this.dyes.flatMap((material) => {
      const { tones, glows } = hurt ? FLASH : material
      return glows ? tones : tones.map((color) => dim(color, level))
    })
    const base = this.spotOf([0, 0, 0])
    const anchorX = Math.round(base.x)
    const anchorY = Math.round(base.y)
    for (let at = 0; at < faces.length; at += FACE) this.drawFace(at, colors, anchorX, anchorY)
    this.finish(target, base.scale, level, solid, sheerness, fringe, visible)
    this.scatter(target, solid, visible)
  }

  private drawFace(at: number, colors: readonly Color[], anchorX: number, anchorY: number): void {
    const { faces, spots, lens, sun } = this
    const vertex = (n: number): Vec => {
      const i = faces[at + n] * 3
      return [spots[i], spots[i + 1], spots[i + 2]]
    }
    const [a, b, c, d] = [vertex(0), vertex(1), vertex(2), vertex(3)]
    const part = faces[at + 5]
    // Głębokość rośnie od widza, więc układ jest lewoskrętny i iloczyn wektorowy trzeba odwrócić.
    const normal = unit(cross(sub(d, b), sub(c, a)))
    const away = dot(normal, a) > 0
    if (away && part > 0) return
    const way = away ? -1 : 1
    const lit = 0.5 + 0.5 * way * (normal[0] * sun[0] + normal[1] * sun[1] - normal[2] * sun[2])
    const ink = faces[at + 4] * TONES
    for (const corners of faces[at + 2] === faces[at + 3] ? [[a, b, c]] : [[a, b, c], [a, c, d]]) {
      const cut = corners.every((p) => p[2] >= NEAR) ? corners : clip(corners)
      if (cut.length < 3) continue
      const flatSpots = cut.map(([side, up, z]) => [lens.center + (side * lens.focal) / z, lens.horizon - (up * lens.focal) / z, 1 / z] as const)
      this.fill(flatSpots, Math.abs(part), ink, lit, colors, anchorX, anchorY)
    }
  }

  /** Sypie poświaty na gotowy obraz: gęsto przy źródle, a dalej coraz rzadziej. */
  private scatter(target: Surface, solid: number, visible: RenderOptions['visible']): void {
    for (const { at, radius, color } of this.shines) {
      const { x, y, z, scale } = this.spotOf(at)
      const reach = radius * scale
      if (z < NEAR || reach < 1.5) continue
      const ink = sheer(color, 0.3)
      for (let row = Math.max(target.minY, Math.floor(y - reach)); row <= Math.min(target.maxY - 1, y + reach); row++) {
        for (let column = Math.max(target.minX, Math.floor(x - reach)); column <= Math.min(target.maxX - 1, x + reach); column++) {
          const thick = (1 - Math.hypot(column - x, row - y) / reach) * 1.25 * solid
          if (thick <= 0 || noiseAt(column, row) + 0.5 > thick || this.hides(column, row, z) || (visible && !visible(column, row, z))) continue
          target.set(column, row, ink)
        }
      }
    }
  }

  /** Wypełnia wypukły wielokąt na ekranie, wiersz po wierszu. */
  private fill(points: readonly Vec[], part: number, ink: number, lit: number, colors: readonly Color[], anchorX: number, anchorY: number): void {
    const { width, height, left, top, near, shown, parts } = this
    let low = Infinity
    let high = -Infinity
    for (const [, y] of points) {
      low = Math.min(low, y)
      high = Math.max(high, y)
    }
    const from = Math.max(0, Math.ceil(low - top - 0.5))
    const to = Math.min(height - 1, Math.ceil(high - top - 0.5) - 1)
    for (let row = from; row <= to; row++) {
      const middle = row + top + 0.5
      let [xa, za, xb, zb] = [Infinity, 0, -Infinity, 0]
      for (let i = 0; i < points.length; i++) {
        const p = points[i]
        const q = points[(i + 1) % points.length]
        if (p[1] <= middle === q[1] <= middle) continue
        const t = (middle - p[1]) / (q[1] - p[1])
        const x = p[0] + (q[0] - p[0]) * t
        const z = p[2] + (q[2] - p[2]) * t
        if (x < xa) [xa, za] = [x, z]
        if (x > xb) [xb, zb] = [x, z]
      }
      const slope = xb > xa ? (zb - za) / (xb - xa) : 0
      const first = Math.max(0, Math.ceil(xa - left - 0.5))
      const final = Math.min(width - 1, Math.ceil(xb - left - 0.5) - 1)
      for (let column = first; column <= final; column++) {
        const i = row * width + column
        const depth = za + (column + left + 0.5 - xa) * slope
        if (depth <= near[i]) continue
        near[i] = depth
        parts[i] = part
        const tone = lit + noiseAt(column + left - anchorX, row + top - anchorY) * 0.2
        shown[i] = colors[ink + (tone >= STEPS[2] ? 3 : tone >= STEPS[1] ? 2 : tone >= STEPS[0] ? 1 : 0)]
      }
    }
  }

  /** Dorysowuje kontur i linie między częściami, a potem przenosi model na obraz. */
  private finish(target: Surface, scale: number, light: number, solid: number, sheerness: number, fringe: RenderOptions['fringe'], visible: RenderOptions['visible']): void {
    const { width, height, left, top, near, shown, parts } = this
    const ink = dim(CONTOUR, Math.max(0.5, light))
    const rims = fringe?.map((color) => dim(color, Math.max(0.3, light)))
    // Z daleka zostaje sama sylwetka: cienkie linie zlałyby się w plamę.
    const lined = scale > 0.62
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const i = row * width + column
        const x = column + left
        const y = row + top
        let color = shown[i]
        let depth = near[i]
        if (parts[i] === 0) {
          // Piksel obok modelu: kontur, a za nim kolorowy brzeg.
          const beside = Math.max(column > 0 ? near[i - 1] : 0, column < width - 1 ? near[i + 1] : 0, row > 0 ? near[i - width] : 0, row < height - 1 ? near[i + width] : 0)
          if (beside > 0) {
            if (!lined) continue
            color = ink
            depth = beside
          } else if (rims && lined) {
            if (column < width - 2 && near[i + 2] > 0) [color, depth] = [rims[0], near[i + 2]]
            else if (column > 1 && near[i - 2] > 0) [color, depth] = [rims[1], near[i - 2]]
            else continue
          } else continue
        } else if (lined) {
          // Linię rysuje ta z dwóch części, która jest dalej od widza.
          let edge = 0
          const look = (j: number, later: boolean) => {
            if (parts[j] === 0 || parts[j] === parts[i] || near[j] < depth || (near[j] === depth && !later)) return
            edge = Math.max(edge, 1 / depth - 1 / near[j] > GAP ? 2 : 1)
          }
          if (column > 0) look(i - 1, false)
          if (column < width - 1) look(i + 1, true)
          if (row > 0) look(i - width, false)
          if (row < height - 1) look(i + width, true)
          if (edge === 2) color = ink
          else if (edge === 1) color = dim(color, 0.66)
        }
        if (solid < 1 && NOISE[(((y >> 1) & 63) << 6) | ((x >> 1) & 63)] + 0.5 >= solid) continue
        if (visible && !visible(x, y, 1 / depth)) continue
        target.set(x, y, sheerness < 1 ? sheer(color, sheerness) : color)
      }
    }
  }
}

/** Przycina wielokąt do tej części, która jest przed okiem. */
function clip(points: readonly Vec[]): Vec[] {
  const out: Vec[] = []
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length]
    if (p[2] >= NEAR) out.push(p)
    if (p[2] >= NEAR !== q[2] >= NEAR) out.push(between(p, q, (NEAR - p[2]) / (q[2] - p[2])))
  })
  return out
}

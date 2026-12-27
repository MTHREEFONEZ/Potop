import { blend, dim, sheer, type Color } from './palette.ts'

/** Wymieszane bity liczby całkowitej (32 bity bez znaku). */
export function hashBits(n: number): number {
  let h = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return (h ^ (h >>> 15)) >>> 0
}

export const hashBits2 = (a: number, b: number): number =>
  hashBits((Math.imul(a, 0x9e3779b1) + Math.imul(b, 0x5f356495)) | 0)

/** Stały „szum" dla liczby całkowitej: zawsze ta sama wartość z [0, 1). */
export const hash = (n: number): number => hashBits(n) / 4294967296

export const hash2 = (a: number, b: number): number => hashBits2(a, b) / 4294967296

/** Długość wektora. Wielokrotnie szybsza od Math.hypot, a liczymy ją dla każdego piksela. */
export const dist = (x: number, y: number): number => Math.sqrt(x * x + y * y)

/** Łagodny szum w czasie – do migotania płomieni. */
export function wave(t: number, seed: number): number {
  const i = Math.floor(t)
  const f = t - i
  const s = f * f * (3 - 2 * f)
  return hash2(i, seed) * (1 - s) + hash2(i + 1, seed) * s
}

/** To, na czym da się malować pędzlem: ekran albo widok 3D. */
export interface Surface {
  readonly minX: number
  readonly maxX: number
  readonly minY: number
  readonly maxY: number
  set(x: number, y: number, color: Color): void
}

/** Mały ekran złożony z „pikseli sztuki". Każdy element gry trafia tu pojedynczymi psiknięciami. */
export class PixelBuffer implements Surface {
  readonly width: number
  readonly height: number
  readonly minX = 0
  readonly maxX: number
  readonly minY = 0
  readonly maxY: number
  readonly pixels: Uint32Array
  private readonly image: ImageData

  constructor(width: number, height: number) {
    this.width = width
    this.height = height
    this.maxX = width
    this.maxY = height
    this.image = new ImageData(width, height)
    this.pixels = new Uint32Array(this.image.data.buffer)
  }

  clear(color: Color = 0): void {
    this.pixels.fill(color)
  }

  set(x: number, y: number, color: Color): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return
    const i = y * this.width + x
    this.pixels[i] = color >>> 24 === 255 ? color : blend(this.pixels[i], color)
  }

  flush(ctx: CanvasRenderingContext2D): void {
    ctx.putImageData(this.image, 0, 0)
  }
}

/** Włosie, słoje drewna albo rysy: pasma o podanym kierunku, które na zmianę jaśnieją i ciemnieją. */
export interface Streak {
  /** Kierunek pasm w radianach (0 = w prawo). */
  turn: number
  /** Grubość i długość pasma w jednostkach rysunku. */
  wide: number
  long: number
  /** O ile pasma różnią się jasnością (0–1). */
  depth: number
}

export interface Ink {
  /** Odcienie od cienia do światła. Bryła sama wybiera właściwy według tego, skąd pada światło. */
  ramp: readonly Color[]
  /** Kolor obrysu grubości jednego piksela. */
  edge?: Color
  /** Siła ziarna sprayu: o ile odcieni mogą się różnić sąsiednie piksele. */
  grain?: number
  streak?: Streak
  /** Świeci samo, więc ciemność go nie przygasza. */
  glows?: boolean
  /** Krycie: poniżej 1 widać przez niego tło (dym, smuga ostrza). */
  alpha?: number
}

export interface BrushOptions {
  /** Pozycja punktu (0, 0) rysunku na ekranie. */
  x: number
  y: number
  /** Ile pikseli przypada na jednostkę rysunku. */
  scale: number
  seed: number
  /** 0–1: w słabym świetle kolory ciemnieją. */
  light?: number
  /** 0–1: jaka część pikseli jest w ogóle rysowana (rozsypywanie się w pył). */
  solid?: number
  /** Obrót całego rysunku wokół punktu (0, 0), w radianach. */
  turn?: number
  /** Rozciągnięcie w poziomie i w pionie. */
  stretch?: readonly [number, number]
  /** Skąd pada światło: w prawo, w górę, od strony widza. */
  sun?: readonly [number, number, number]
  /** Czy piksel jest odsłonięty (ściany zasłaniają obiekty). */
  visible?: (x: number, y: number) => boolean
}

const SUN = [0.42, 0.5, 0.76] as const

/**
 * Pędzel do rysowania obiektów z prostych brył. Oś y rysunku idzie w górę, a każda
 * bryła jest cieniowana tak, jakby padało na nią światło świecy.
 */
export class Brush {
  private readonly buffer: Surface
  private readonly o: BrushOptions
  private readonly cos: number
  private readonly sin: number
  private readonly sx: number
  private readonly sy: number
  private readonly sun: readonly [number, number, number]
  private shape = 0
  /** Jasność ostatnio badanego punktu bryły (0–1) – ustawia ją funkcja odległości. */
  private lit = 0

  constructor(buffer: Surface, options: BrushOptions) {
    this.buffer = buffer
    this.o = options
    this.cos = Math.cos(options.turn ?? 0)
    this.sin = Math.sin(options.turn ?? 0)
    this.sx = options.scale * (options.stretch?.[0] ?? 1)
    this.sy = options.scale * (options.stretch?.[1] ?? 1)
    // Światło nie obraca się razem z rysunkiem.
    const [x, y, z] = options.sun ?? SUN
    this.sun = [x * this.cos + y * this.sin, y * this.cos - x * this.sin, z]
  }

  /** Wspólna pętla: `distance` zwraca wartość < 0 w środku bryły, w jednostkach rysunku. */
  private paint(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    ink: Ink,
    distance: (u: number, v: number) => number,
    roughness: number,
  ): void {
    const { x, y, seed, visible, light = 1, solid = 1 } = this.o
    const { buffer, cos, sin, sx, sy } = this
    const id = ++this.shape * 53
    let left = Infinity
    let right = -Infinity
    let top = Infinity
    let bottom = -Infinity
    for (let corner = 0; corner < 4; corner++) {
      const u = (corner & 1 ? maxX : minX) * sx
      const v = (corner & 2 ? maxY : minY) * sy
      const px = x + u * cos - v * sin
      const py = y - u * sin - v * cos
      left = Math.min(left, px)
      right = Math.max(right, px)
      top = Math.min(top, py)
      bottom = Math.max(bottom, py)
    }
    const fromX = Math.max(buffer.minX, Math.floor(left) - 1)
    const toX = Math.min(buffer.maxX - 1, Math.ceil(right) + 1)
    const fromY = Math.max(buffer.minY, Math.floor(top) - 1)
    const toY = Math.min(buffer.maxY - 1, Math.ceil(bottom) + 1)
    if (fromX > toX || fromY > toY) return

    const shown = ink.glows ? 1 : Math.round(light * 14) / 14
    const { alpha } = ink
    const ramp = shown >= 1 && alpha === undefined ? ink.ramp : ink.ramp.map((color) => sheer(dim(color, shown), alpha ?? 1))
    const edge = ink.edge === undefined ? undefined : dim(ink.edge, shown)
    const count = ramp.length
    const grain = (ink.grain ?? 1) / 2
    const { streak } = ink
    const along = streak ? Math.cos(streak.turn) : 0
    const across = streak ? Math.sin(streak.turn) : 0
    const originX = Math.round(x)
    const originY = Math.round(y)
    const size = Math.min(sx, sy)
    // Bardzo małe rysunki nie dostają obrysu, bo nic by z nich nie zostało.
    const rim = size < 0.75 ? 0 : 1.05

    for (let py = fromY; py <= toY; py++) {
      const dy = y - py - 0.5
      let inside = false
      for (let px = fromX; px <= toX; px++) {
        const dx = px + 0.5 - x
        const u = (dx * cos + dy * sin) / sx
        const v = (dy * cos - dx * sin) / sy
        const d = distance(u, v) * size
        if (d >= roughness) {
          // Bryły są wypukłe: za drugim brzegiem nic już nie ma, a przed pierwszym można skoczyć o tyle, ile do niego brakuje.
          if (inside) break
          px += Math.floor((d - roughness) * 0.6)
          continue
        }
        inside = true
        const bits = hashBits2(px - originX + id, py - originY + seed * 3)
        if (d >= ((bits & 255) / 127.5 - 1) * roughness) continue
        if (visible && !visible(px, py)) continue
        if (solid < 1 && ((bits >>> 24) & 255) / 255 >= solid) continue
        if (edge !== undefined && d > -rim) {
          buffer.set(px, py, edge)
          continue
        }
        let level = this.lit
        if (streak) {
          const strand = Math.floor((v * along - u * across) / streak.wide)
          const part = Math.floor((u * along + v * across) / streak.long + hash2(strand, seed + 7))
          level += (hash2(strand * 31 + part, seed + id) - 0.5) * streak.depth
        }
        const step = Math.floor(level * count + (((bits >>> 8) & 255) / 127.5 - 1) * grain)
        buffer.set(px, py, ramp[step < 0 ? 0 : step >= count ? count - 1 : step])
      }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, ink: Ink, roughness = 0.45): void {
    const small = Math.min(rx, ry)
    const [lx, ly, lz] = this.sun
    this.paint(
      cx - rx,
      cx + rx,
      cy - ry,
      cy + ry,
      ink,
      (u, v) => {
        const nx = (u - cx) / rx
        const ny = (v - cy) / ry
        const r2 = nx * nx + ny * ny
        this.lit = 0.42 + 0.56 * (nx * lx + ny * ly + (r2 < 1 ? Math.sqrt(1 - r2) : 0) * lz)
        return (Math.sqrt(r2) - 1) * small
      },
      roughness,
    )
  }

  /** Linia o zmiennej grubości (od ra do rb), cieniowana jak walec. */
  line(ax: number, ay: number, bx: number, by: number, ra: number, rb: number, ink: Ink, roughness = 0.4): void {
    const r = Math.max(ra, rb)
    const dx = bx - ax
    const dy = by - ay
    const lengthSq = dx * dx + dy * dy || 1
    const [lx, ly, lz] = this.sun
    this.paint(
      Math.min(ax, bx) - r,
      Math.max(ax, bx) + r,
      Math.min(ay, by) - r,
      Math.max(ay, by) + r,
      ink,
      (u, v) => {
        const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / lengthSq))
        const ox = u - ax - dx * t
        const oy = v - ay - dy * t
        const wide = ra + (rb - ra) * t
        const off = dist(ox, oy)
        const nx = ox / wide
        const ny = oy / wide
        const r2 = nx * nx + ny * ny
        this.lit = 0.42 + 0.56 * (nx * lx + ny * ly + (r2 < 1 ? Math.sqrt(1 - r2) : 0) * lz)
        return off - wide
      },
      roughness,
    )
  }

  /** Wypukły wielokąt podany punktami po kolei. `tilt` przechyla jego powierzchnię ku światłu lub od niego. */
  poly(points: readonly (readonly [number, number])[], ink: Ink, roughness = 0.45, tilt = 0): void {
    const xs = points.map((p) => p[0])
    const ys = points.map((p) => p[1])
    const minX = Math.min(...xs)
    const maxX = Math.max(...xs)
    const minY = Math.min(...ys)
    const maxY = Math.max(...ys)
    let area = 0
    points.forEach(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length]
      area += ax * by - bx * ay
    })
    // Każdy bok to prosta nx·u + ny·v + c, dodatnia na zewnątrz wielokąta.
    const side = Math.sign(area) || 1
    const edges = points.flatMap(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length]
      const scale = side / (dist(bx - ax, by - ay) || 1)
      return [(by - ay) * scale, (ax - bx) * scale, ((bx - ax) * ay - (by - ay) * ax) * scale]
    })
    const [lx, ly] = this.sun
    const midX = (minX + maxX) / 2
    const midY = (minY + maxY) / 2
    const reachX = (0.5 / (maxX - minX || 1)) * lx
    const reachY = (0.5 / (maxY - minY || 1)) * ly
    this.paint(
      minX,
      maxX,
      minY,
      maxY,
      ink,
      (u, v) => {
        let worst = -Infinity
        for (let i = 0; i < edges.length; i += 3) {
          const d = edges[i] * u + edges[i + 1] * v + edges[i + 2]
          if (d > worst) worst = d
        }
        this.lit = 0.55 + tilt + (u - midX) * reachX + (v - midY) * reachY
        return worst
      },
      roughness,
    )
  }

  rect(minX: number, minY: number, maxX: number, maxY: number, ink: Ink, roughness = 0.3, tilt = 0): void {
    this.poly([[minX, minY], [maxX, minY], [maxX, maxY], [minX, maxY]], ink, roughness, tilt)
  }
}

/** Nieruchomy rysunek zapamiętany raz i potem tylko wklejany – dla dużych obrazków na pierwszym planie. */
export class Stamp {
  private key = ''
  private buffer = new PixelBuffer(1, 1)
  private originX = 0
  private originY = 0

  /** Rysuje od nowa tylko wtedy, gdy zmienił się `key`. Punkt (0, 0) rysunku trafia w (x, y) na `target`. */
  draw(
    target: PixelBuffer,
    x: number,
    y: number,
    key: string,
    box: { left: number; right: number; up: number; down: number },
    paint: (buffer: PixelBuffer, x: number, y: number) => void,
  ): void {
    if (key !== this.key) {
      this.key = key
      this.originX = Math.ceil(box.left)
      this.originY = Math.ceil(box.up)
      this.buffer = new PixelBuffer(this.originX + Math.ceil(box.right), this.originY + Math.ceil(box.down))
      paint(this.buffer, this.originX, this.originY)
    }
    const { width, height, pixels } = this.buffer
    const left = Math.round(x) - this.originX
    const top = Math.round(y) - this.originY
    const fromX = Math.max(0, -left)
    const toX = Math.min(width, target.width - left)
    for (let row = Math.max(0, -top); row < Math.min(height, target.height - top); row++) {
      const to = (row + top) * target.width + left
      for (let column = fromX; column < toX; column++) {
        const color = pixels[row * width + column]
        if (color !== 0) target.pixels[to + column] = color
      }
    }
  }
}

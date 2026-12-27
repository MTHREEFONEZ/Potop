import type { Color } from './palette.ts'

/** Stały „szum" dla liczby całkowitej: zawsze ta sama wartość z [0, 1). */
export function hash(n: number): number {
  let h = Math.imul(n ^ (n >>> 15), 0x2c1b3c6d)
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39)
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

export const hash2 = (a: number, b: number): number => hash((Math.imul(a, 0x9e3779b1) + Math.imul(b, 0x5f356495)) | 0)

/** Łagodny szum w czasie – do migotania płomieni. */
export function wave(t: number, seed: number): number {
  const i = Math.floor(t)
  const f = t - i
  const s = f * f * (3 - 2 * f)
  return hash2(i, seed) * (1 - s) + hash2(i + 1, seed) * s
}

/** Mały ekran złożony z „pikseli sztuki". Każdy element gry trafia tu pojedynczymi psiknięciami. */
export class PixelBuffer {
  readonly width: number
  readonly height: number
  /** Obszar, w którym warto rysować – przy przechyle jest większy niż ekran. */
  minX = 0
  maxX: number
  minY = 0
  maxY: number
  private readonly image: ImageData
  private readonly pixels: Uint32Array
  private cos = 1
  private sin = 0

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

  /** Przechył obrazu wokół środka (gdy gracz leży na ziemi). */
  setRoll(angle: number): void {
    this.cos = Math.cos(angle)
    this.sin = Math.sin(angle)
    const { width, height } = this
    const halfX = (Math.abs(this.cos) * width + Math.abs(this.sin) * height) / 2
    const halfY = (Math.abs(this.sin) * width + Math.abs(this.cos) * height) / 2
    this.minX = Math.floor(width / 2 - halfX)
    this.maxX = Math.ceil(width / 2 + halfX)
    this.minY = Math.floor(height / 2 - halfY)
    this.maxY = Math.ceil(height / 2 + halfY)
  }

  set(x: number, y: number, color: Color): void {
    if (this.sin !== 0) {
      const dx = x - this.width / 2
      const dy = y - this.height / 2
      x = Math.round(this.width / 2 + dx * this.cos - dy * this.sin)
      y = Math.round(this.height / 2 + dx * this.sin + dy * this.cos)
    }
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return
    this.pixels[y * this.width + x] = color
  }

  /** Rozpływanie w ciemność: zostawia tylko część pikseli. */
  dissolve(keep: number, seed: number): void {
    if (keep >= 1) return
    for (let i = 0; i < this.pixels.length; i++) if (hash2(i, seed) >= keep) this.pixels[i] = 0xff000000
  }

  /** Zabarwia losowe ciemne piksele przy krawędziach ekranu, np. na czerwono po ciosie. */
  vignette(color: Color, strength: number, seed: number): void {
    if (strength <= 0) return
    const { width, height } = this
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const nx = Math.abs((x + 0.5) / width - 0.5) * 2
        const ny = Math.abs((y + 0.5) / height - 0.5) * 2
        const edge = Math.max(nx ** 4, ny ** 4) * strength
        if (hash2(y * width + x, seed) < edge) this.pixels[y * width + x] = color
      }
    }
  }

  flush(ctx: CanvasRenderingContext2D): void {
    ctx.putImageData(this.image, 0, 0)
  }
}

export interface Ink {
  fill: Color
  /** Kolor drobin w środku kształtu. */
  speck?: Color
  /** Kolor krawędzi. */
  edge?: Color
  /** Jaka część wnętrza dostaje kolor drobin (0–1). */
  specks?: number
}

export interface BrushOptions {
  /** Pozycja punktu (0, 0) rysunku na ekranie. */
  x: number
  y: number
  /** Ile pikseli przypada na jednostkę rysunku. */
  scale: number
  seed: number
  /** 0–1: w słabym świetle psiknięcia są rzadsze. */
  light?: number
  /** Czy kolumna ekranu jest odsłonięta (ściany zasłaniają obiekty). */
  visible?: (x: number) => boolean
}

/**
 * Pędzel do rysowania obiektów z prostych kształtów. Oś y rysunku idzie w górę,
 * a brzegi każdego kształtu są nieregularne, jakby były zrobione sprayem.
 */
export class Brush {
  private readonly buffer: PixelBuffer
  private readonly o: Required<BrushOptions>
  private shape = 0

  constructor(buffer: PixelBuffer, options: BrushOptions) {
    this.buffer = buffer
    this.o = { light: 1, visible: () => true, ...options }
  }

  private plot(px: number, py: number, ink: Ink, nearEdge: boolean, rough: number): void {
    if (!this.o.visible(px)) return
    const noise = hash2(px - Math.round(this.o.x) + rough * 7919, (py - Math.round(this.o.y)) * 131 + this.o.seed)
    if (this.o.light < 1 && noise * 0.9 > this.o.light) {
      this.buffer.set(px, py, 0xff000000)
      return
    }
    const other = hash2(py * 17 + rough, px * 29 + this.o.seed)
    if (nearEdge && ink.edge !== undefined && other < 0.82) this.buffer.set(px, py, ink.edge)
    else if (ink.speck !== undefined && other < (ink.specks ?? 0.25)) this.buffer.set(px, py, ink.speck)
    else this.buffer.set(px, py, ink.fill)
  }

  /** Wspólna pętla: `distance` zwraca wartość < 0 w środku, a wynik podaje w pikselach. */
  private paint(
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    ink: Ink,
    distance: (u: number, v: number) => number,
    roughness: number,
  ): void {
    const { x, y, scale, seed } = this.o
    const id = ++this.shape
    const { buffer } = this
    const fromX = Math.max(buffer.minX, Math.floor(x + minX * scale) - 1)
    const toX = Math.min(buffer.maxX, Math.ceil(x + maxX * scale) + 1)
    const fromY = Math.max(buffer.minY, Math.floor(y - maxY * scale) - 1)
    const toY = Math.min(buffer.maxY, Math.ceil(y - minY * scale) + 1)
    for (let py = fromY; py <= toY; py++) {
      for (let px = fromX; px <= toX; px++) {
        const u = (px + 0.5 - x) / scale
        const v = (y - py - 0.5) / scale
        const d = distance(u, v) * scale
        const wobble = (hash2(px - Math.round(x) + id * 53, py - Math.round(y) + seed * 3) - 0.5) * 2 * roughness
        if (d < wobble) this.plot(px, py, ink, d > -1.15, id)
      }
    }
  }

  ellipse(cx: number, cy: number, rx: number, ry: number, ink: Ink, roughness = 0.7): void {
    const small = Math.min(rx, ry)
    this.paint(cx - rx, cx + rx, cy - ry, cy + ry, ink, (u, v) => (Math.hypot((u - cx) / rx, (v - cy) / ry) - 1) * small, roughness)
  }

  /** Linia o zmiennej grubości (od ra do rb). */
  line(ax: number, ay: number, bx: number, by: number, ra: number, rb: number, ink: Ink, roughness = 0.5): void {
    const r = Math.max(ra, rb)
    const dx = bx - ax
    const dy = by - ay
    const lengthSq = dx * dx + dy * dy || 1
    this.paint(
      Math.min(ax, bx) - r,
      Math.max(ax, bx) + r,
      Math.min(ay, by) - r,
      Math.max(ay, by) + r,
      ink,
      (u, v) => {
        const t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / lengthSq))
        return Math.hypot(u - ax - dx * t, v - ay - dy * t) - (ra + (rb - ra) * t)
      },
      roughness,
    )
  }

  /** Wypukły wielokąt podany punktami po kolei. */
  poly(points: readonly (readonly [number, number])[], ink: Ink, roughness = 0.6): void {
    const xs = points.map((p) => p[0])
    const ys = points.map((p) => p[1])
    let area = 0
    points.forEach(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length]
      area += ax * by - bx * ay
    })
    // Każdy bok to prosta nx·u + ny·v + c, dodatnia na zewnątrz wielokąta.
    const side = Math.sign(area) || 1
    const edges = points.flatMap(([ax, ay], i) => {
      const [bx, by] = points[(i + 1) % points.length]
      const scale = side / (Math.hypot(bx - ax, by - ay) || 1)
      return [(by - ay) * scale, (ax - bx) * scale, ((bx - ax) * ay - (by - ay) * ax) * scale]
    })
    this.paint(
      Math.min(...xs),
      Math.max(...xs),
      Math.min(...ys),
      Math.max(...ys),
      ink,
      (u, v) => {
        let worst = -Infinity
        for (let i = 0; i < edges.length; i += 3) worst = Math.max(worst, edges[i] * u + edges[i + 1] * v + edges[i + 2])
        return worst
      },
      roughness,
    )
  }

  rect(minX: number, minY: number, maxX: number, maxY: number, ink: Ink, roughness = 0.5): void {
    this.paint(
      minX,
      maxX,
      minY,
      maxY,
      ink,
      (u, v) => Math.max(minX - u, u - maxX, minY - v, v - maxY),
      roughness,
    )
  }
}

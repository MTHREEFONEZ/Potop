import type { Tile } from '../game/types.ts'
import { archHeight, CEILING, type Door, type Panel, type TileGeometry } from './geometry.ts'
import { shadowAt, type Light } from './lights.ts'
import type { View } from './view.ts'

/** Oko gracza i rzut na ekran. */
export interface Eye {
  x: number
  y: number
  h: number
  /** Kierunek patrzenia. */
  fx: number
  fy: number
  focal: number
  horizon: number
  /** Środek ekranu w poziomie. */
  center: number
}

/** Plama cienia pod przedmiotem albo postacią. */
export interface Shade {
  x: number
  y: number
  r: number
}

export interface VisibleTile {
  tile: Tile
  geometry: TileGeometry
  lights: Light[]
  /** Światło odbite od ścian: tylko tam, gdzie płoną pochodnie. */
  ambient: number
  /** 0–1: ile psiknięć nowej płytki już widać. */
  reveal: number
  /** Przejścia zasnute mroczną aurą. */
  veils: Door[]
  /** Czy teleport na tej płytce działa. */
  awake: boolean
  /** Jak mocno świeci tu światło Szamanki (0–1). */
  magic: number
  shades: Shade[]
}

/** Rodzaj pionowej płaszczyzny; te same numery zna shader murów. */
export const FACE = { plain: 0, front: 1, jamb: 2, rubble: 3, arch: 4, soffit: 5, veil: 6, portal: 7 } as const

/** Płaszczyzna, którą widać w tej klatce. */
export interface Face {
  panel: Panel
  kind: number
  tile: number
}

const NEAR = 0.02
const MAX_ARCHES = 14
/** Podłoga i sufity mają numery ujemne: -(1 + 3 · płytka + rodzaj). */
const FLOOR = 0

/**
 * Sprawdza, co widać: dla każdej kolumny ekranu puszczamy promień i od góry do
 * dołu zapisujemy, jaka powierzchnia jest w danym pikselu i jak daleko. Kolory
 * i światło liczy już karta graficzna.
 */
export class Raycaster {
  /** Płaszczyzny z tej klatki; powierzchnia numer n to `faces[n - 1]`. */
  readonly faces: Face[] = []

  private view!: View
  private eye!: Eye
  private tiles: readonly VisibleTile[] = []

  // Wynik rzutowania: najbliższa pełna ściana i łuki przed nią, osobno dla każdej kolumny.
  private depth = new Float32Array(0)
  private hit = new Int32Array(0)
  private archCount = new Uint8Array(0)
  private archDepth = new Float32Array(0)
  private archFace = new Int32Array(0)
  /** Odległość podłogi albo sufitu w kolejnych wierszach. */
  private readonly rows = new Map<number, Float32Array>()

  scan(view: View, eye: Eye, tiles: readonly VisibleTile[]): void {
    this.view = view
    this.eye = eye
    this.tiles = tiles
    this.rows.clear()
    this.cast()
    for (let column = view.minX; column < view.maxX; column++) this.column(column)
  }

  sideOf(x: number, y: number): number {
    return (x - this.eye.x) * -this.eye.fy + (y - this.eye.y) * this.eye.fx
  }

  depthOf(x: number, y: number): number {
    return (x - this.eye.x) * this.eye.fx + (y - this.eye.y) * this.eye.fy
  }

  // ---------- Rzutowanie ----------

  private cast(): void {
    const columns = this.view.width
    if (this.depth.length < columns) {
      this.depth = new Float32Array(columns)
      this.hit = new Int32Array(columns)
      this.archCount = new Uint8Array(columns)
      this.archDepth = new Float32Array(columns * MAX_ARCHES)
      this.archFace = new Int32Array(columns * MAX_ARCHES)
    }
    this.depth.fill(Infinity)
    this.hit.fill(0)
    this.archCount.fill(0)
    this.faces.length = 0

    this.tiles.forEach(({ geometry, veils }, tile) => {
      for (const wall of geometry.walls) if (this.isFacing(wall)) this.solid(wall, FACE[wall.kind], tile)
      for (const veil of veils) this.solid(veil.border, FACE.veil, tile)
      for (const arch of geometry.arches) {
        const face = this.faces.push({ panel: arch, kind: this.isFacing(arch) ? FACE.arch : FACE.soffit, tile })
        this.project(arch, (slot, z) => {
          const count = this.archCount[slot]
          if (count === MAX_ARCHES) return
          let at = slot * MAX_ARCHES + count
          for (; at > slot * MAX_ARCHES && this.archDepth[at - 1] > z; at--) {
            this.archDepth[at] = this.archDepth[at - 1]
            this.archFace[at] = this.archFace[at - 1]
          }
          this.archDepth[at] = z
          this.archFace[at] = face
          this.archCount[slot]++
        })
      }
    })
  }

  /** Czy oko jest po tej stronie płaszczyzny, z której ją widać. */
  isFacing(panel: Panel): boolean {
    return (this.eye.x - panel.ax) * panel.nx + (this.eye.y - panel.ay) * panel.ny > 0
  }

  private solid(panel: Panel, kind: number, tile: number): void {
    const face = this.faces.push({ panel, kind, tile })
    this.project(panel, (slot, z) => {
      if (z >= this.depth[slot]) return
      this.depth[slot] = z
      this.hit[slot] = face
    })
  }

  /** Woła `visit` dla każdej kolumny, w której widać odcinek. */
  private project(panel: Panel, visit: (slot: number, z: number) => void): void {
    const { view, eye } = this
    let au = this.sideOf(panel.ax, panel.ay)
    let az = this.depthOf(panel.ax, panel.ay)
    let bu = this.sideOf(panel.bx, panel.by)
    let bz = this.depthOf(panel.bx, panel.by)
    if (az < NEAR && bz < NEAR) return
    if (az < NEAR) {
      au += ((bu - au) * (NEAR - az)) / (bz - az)
      az = NEAR
    } else if (bz < NEAR) {
      bu += ((au - bu) * (NEAR - bz)) / (az - bz)
      bz = NEAR
    }
    const ax = eye.center + (eye.focal * au) / az
    const bx = eye.center + (eye.focal * bu) / bz
    const from = Math.max(view.minX, Math.ceil(Math.min(ax, bx) - 0.5))
    const to = Math.min(view.maxX - 1, Math.floor(Math.max(ax, bx) - 0.5))
    const span = bx - ax || 1e-6
    for (let column = from; column <= to; column++) {
      const t = (column + 0.5 - ax) / span
      visit(column - view.minX, 1 / (1 / az + (1 / bz - 1 / az) * t))
    }
  }

  // ---------- Kolumny ----------

  private column(column: number): void {
    const { view, eye, faces } = this
    const slot = column - view.minX
    const k = (column + 0.5 - eye.center) / eye.focal
    // Kierunek promienia na jednostkę głębokości.
    const rx = eye.fx - eye.fy * k
    const ry = eye.fy + eye.fx * k
    const solidZ = this.depth[slot]
    const hit = this.hit[slot]
    const rowOf = (h: number, z: number) => eye.horizon - (eye.focal * (h - eye.h)) / z
    /** Odległość promienia od osi przejścia. */
    const sideAt = ({ ax, ay, bx, by, nx, ny }: Panel, z: number) =>
      (eye.x + rx * z - (ax + bx) / 2) * -ny + (eye.y + ry * z - (ay + by) / 2) * nx

    const first = slot * MAX_ARCHES
    let count = 0
    while (count < this.archCount[slot] && this.archDepth[first + count] < solidZ) count++

    let top = view.minY
    if (hit === 0) {
      // Nie powinno się zdarzyć; na wszelki wypadek zostaje czerń.
      this.fill(column, top, view.maxY, Infinity, 0)
      return
    }
    const { kind, tile } = faces[hit - 1]
    const inDoor = kind === FACE.veil || kind === FACE.jamb || kind === FACE.rubble || kind === FACE.portal
    let tunnel = inDoor

    for (let i = 0; i < count; i++) {
      const z = this.archDepth[first + i]
      const id = this.archFace[first + i]
      const arch = faces[id - 1]
      const edge = rowOf(archHeight(sideAt(arch.panel, z)), z)
      tunnel = arch.kind === FACE.arch
      if (tunnel) top = this.ceiling(column, top, z, arch.tile)
      top = this.fill(column, top, edge, z, id)
    }

    // Spód sklepienia należy do ściany, która za nim stoi: shader pozna go po wysokości.
    if (!tunnel && !inDoor) top = this.ceiling(column, top, solidZ, tile)
    top = this.fill(column, top, rowOf(0, solidZ), solidZ, hit)
    this.flat(column, top, view.maxY, 0, FLOOR, tile)
  }

  /** Pierwszy wiersz, który leży już pod krawędzią na wysokości `edge`. */
  private limit(edge: number): number {
    return Math.max(this.view.minY, Math.min(this.view.maxY, Math.ceil(edge - 0.5)))
  }

  /** Pionowa powierzchnia: w całej kolumnie ta sama odległość. */
  private fill(column: number, top: number, edge: number, z: number, id: number): number {
    const bottom = this.limit(edge)
    if (bottom <= top) return top
    const { surfaces, minY } = this.view
    const start = this.view.column(column)
    for (let i = start + (top - minY) * 2, end = start + (bottom - minY) * 2; i < end; i += 2) {
      surfaces[i] = z
      surfaces[i + 1] = id
    }
    return bottom
  }

  private ceiling(column: number, top: number, z: number, tile: number): number {
    const { kind } = this.tiles[tile].tile
    const height = CEILING[kind]
    return this.flat(column, top, this.eye.horizon - (this.eye.focal * (height - this.eye.h)) / z, height, kind === 'chamber' ? 1 : 2, tile)
  }

  /** Podłoga albo sufit. */
  private flat(column: number, top: number, edge: number, height: number, sort: number, tile: number): number {
    const bottom = this.limit(edge)
    if (bottom <= top) return top
    const { surfaces, minY } = this.view
    const rows = this.rowsOf(height)
    const id = -(1 + tile * 3 + sort)
    const start = this.view.column(column)
    for (let row = top - minY; row < bottom - minY; row++) {
      surfaces[start + row * 2] = rows[row]
      surfaces[start + row * 2 + 1] = id
    }
    return bottom
  }

  private rowsOf(height: number): Float32Array {
    let rows = this.rows.get(height)
    if (!rows) {
      const { view, eye } = this
      const drop = eye.focal * (eye.h - height)
      rows = Float32Array.from({ length: view.height }, (_, row) => Math.max(0, drop / (row + view.minY + 0.5 - eye.horizon)))
      this.rows.set(height, rows)
    }
    return rows
  }

  // ---------- Światło obiektów ----------

  /** Jasność w punkcie, bez kierunku – dla postaci i przedmiotów. */
  glowAt(tile: VisibleTile, x: number, y: number, h: number): number {
    let sum = tile.ambient
    for (const light of tile.lights) {
      const dx = x - light.x
      const dy = y - light.y
      const d2 = dx * dx + dy * dy + (light.h - h) ** 2
      const reach = light.reach * light.reach
      if (d2 >= reach) continue
      const fade = 1 - d2 / reach
      sum += ((light.power * fade * fade * light.core) / (d2 + light.core)) * (light.shadows ? shadowAt(light.shadows, dx, dy) : 1)
    }
    return sum
  }
}


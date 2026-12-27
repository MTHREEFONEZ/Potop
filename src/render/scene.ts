import { DURATION } from '../game/config.ts'
import { cellKey, DIRS, neighbour, passageAt, sameCell, tileAt } from '../game/dungeon.ts'
import { currentPlayer, phaseDuration } from '../game/reducer.ts'
import type { Cell, GameState, Phase, Tile } from '../game/types.ts'
import { Camera, REVEAL_MS, smooth } from './camera.ts'
import { geometryOf, type FloorArea, type TileGeometry, type Wall } from './geometry.ts'
import { C, PLAYER_LOOKS, type Color } from './palette.ts'
import { hash2, PixelBuffer, wave, type BrushOptions } from './spray.ts'
import {
  CHEST_WIDTH,
  drawAdventurer,
  drawBurst,
  drawCandleHand,
  drawChest,
  drawFallen,
  drawKey,
  drawRat,
  drawRatEyes,
  drawStone,
  drawTorch,
  FIGURE_HEIGHT,
  KEY_WIDTH,
  RAT_WIDTH,
} from './sprites.ts'

// Rzut na ekran, w ułamkach wysokości obrazu.
const FOCAL = 0.76
const HORIZON = 0.32

const NEAR = 0.05
/** Na monitorach 120 Hz i szybszych wystarczy rysować co drugą klatkę. */
const MIN_FRAME_MS = 9.5
const WALL_TOP = 1.5
const VIEW_STEPS = 6
const CANDLE_RADIUS = 1.95

// Gęstość sprayu: psiknięcia na piksel linii i na piksel powierzchni.
const EDGE_DENSITY = 0.68
const SILL_DENSITY = 0.5
const FLOOR_DENSITY = 0.058
const WALL_DENSITY = 0.016
const RUBBLE_DENSITY = 0.16

// Ciągi, które wypełniają odcinek i kwadrat równomiernie już od pierwszych punktów.
const GOLDEN = 0.6180339887498949
const PLASTIC_A = 0.7548776662466927
const PLASTIC_B = 0.5698402909980532

interface Light {
  x: number
  y: number
  h: number
  power: number
  radius: number
}

interface VisibleTile {
  tile: Tile
  geometry: TileGeometry
  lights: Light[]
  /** 0–1: ile psiknięć nowej płytki już widać. */
  reveal: number
}

export interface Hotspot {
  kind: 'item' | 'chest'
  left: number
  right: number
  top: number
  bottom: number
}

type Ramp = (light: number, noise: number) => Color

const stone: Ramp = (light, noise) => {
  if (light > 0.95 && noise < 0.16) return C.greenLight
  if (light > 0.36) return C.green
  return light > 0.13 ? C.greenDark : C.moss
}
const mortar: Ramp = (light, noise) => {
  if (light > 1 && noise < 0.25) return C.brown
  return light > 0.42 ? C.greenDark : C.moss
}
const earth: Ramp = (light, noise) => {
  if (light > 0.95 && noise < 0.22) return C.brownLight
  return light > 0.3 ? C.brown : C.brownDark
}
const gravel: Ramp = (light, noise) => {
  if (light < 0.25) return C.moss
  return noise < 0.35 ? C.grey : noise < 0.7 ? C.greyMid : C.greyDark
}
const blood: Ramp = (light, noise) => (light > 0.3 && noise < 0.6 ? C.red : C.brownDark)

const fract = (v: number): number => v - Math.floor(v)
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))

/** Skąd patrzy aktywny gracz – w marszu liczymy od płytki, z której wychodzi. */
function originOf(state: GameState): Cell {
  const { phase } = state
  if (phase.name === 'walk') return phase.from
  if (phase.name === 'retreat') return phase.path[phase.step]
  return currentPlayer(state).cell
}

/** Gdzie na płytce stoi gracz, który teraz nie ma tury. */
function standingSpot(tile: Tile, index: number): Cell {
  if (tile.kind === 'corridor') return tile
  const s = index === 0 ? -1 : 1
  return { x: tile.x + 0.27 * s, y: tile.y + 0.27 * s }
}

export class SceneRenderer {
  readonly camera = new Camera()
  /** Miejsca na ekranie, w które można kliknąć (klucz na podłodze, skrzynia). */
  hotspots: Hotspot[] = []

  private readonly ctx: CanvasRenderingContext2D
  private buffer = new PixelBuffer(1, 1)
  private depth = new Float32Array(1)
  private phaseId = -1
  private phaseStart = 0
  private last = 0

  // Rzut kamery w bieżącej klatce.
  private focal = 1
  private horizon = 0
  private fx = 0
  private fy = -1

  constructor(canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d', { alpha: false })!
  }

  resize(width: number, height: number): void {
    this.ctx.canvas.width = width
    this.ctx.canvas.height = height
    this.buffer = new PixelBuffer(width, height)
    this.last = 0
  }

  render(state: GameState, now: number): void {
    if (now - this.last < MIN_FRAME_MS) return
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    if (state.phaseId !== this.phaseId) {
      this.phaseId = state.phaseId
      this.phaseStart = now
    }
    const elapsed = now - this.phaseStart
    const time = now / 1000
    const { camera, buffer } = this

    camera.update(state, elapsed, dt, time)
    buffer.clear(C.black)
    buffer.setRoll(camera.roll)
    this.project()
    this.hotspots = []

    const tiles = this.collect(state, elapsed, time)
    this.castWalls(tiles)
    for (const view of tiles) for (const area of view.geometry.floor) this.sprayFloor(view, area)
    for (const view of tiles) this.sprayStructure(view)
    this.drawObjects(state, tiles, elapsed, time)

    buffer.setRoll(0)
    this.drawHand(state, elapsed, time)
    this.drawOverlay(state, elapsed)
    buffer.flush(this.ctx)
  }

  /** Ustala rzut kamery na tę klatkę i czyści bufor odległości. */
  private project(): void {
    const { height, minX, maxX } = this.buffer
    const { yaw } = this.camera
    this.focal = height * FOCAL
    this.horizon = height * (HORIZON - this.camera.tilt)
    this.fx = Math.sin(yaw)
    this.fy = -Math.cos(yaw)
    const columns = maxX - minX + 1
    if (this.depth.length < columns) this.depth = new Float32Array(columns)
    this.depth.fill(Infinity)
  }

  private sideOf(x: number, y: number): number {
    return (x - this.camera.x) * -this.fy + (y - this.camera.y) * this.fx
  }

  private depthOf(x: number, y: number): number {
    return (x - this.camera.x) * this.fx + (y - this.camera.y) * this.fy
  }

  private isOpen(column: number, z: number): boolean {
    const wall = this.depth[Math.floor(column) - this.buffer.minX]
    return wall === undefined || z <= wall * 1.02 + 0.008
  }

  /** Płytki, które może być widać: osiągalne przejściami w kilku krokach. */
  private collect(state: GameState, elapsed: number, time: number): VisibleTile[] {
    const { phase, tiles } = state
    const origin = originOf(state)
    const steps = new Map<string, number>([[cellKey(origin), 0]])
    const found: Tile[] = [tileAt(tiles, origin)!]
    for (let i = 0; i < found.length; i++) {
      const step = steps.get(cellKey(found[i]))!
      if (step === VIEW_STEPS) continue
      for (const dir of DIRS) {
        const next = neighbour(found[i], dir)
        if (steps.has(cellKey(next)) || passageAt(tiles, found[i], dir) !== 'open') continue
        steps.set(cellKey(next), step + 1)
        found.push(tileAt(tiles, next)!)
      }
    }

    const player = currentPlayer(state)
    let candle = 0.93 + wave(time * 6, 1) * 0.16
    if (phase.name === 'event' && phase.event === 'rat') candle *= 0.45 + 0.55 * smooth((elapsed - 350) / 400)
    if (player.downed) candle *= 0.75
    const candleLight: Light = {
      x: this.camera.x + this.fx * 0.05,
      y: this.camera.y + this.fy * 0.05,
      h: this.camera.eye,
      power: candle,
      radius: player.downed ? 1.35 : CANDLE_RADIUS,
    }
    const other = state.players[state.current === 0 ? 1 : 0]

    return found.map((tile) => {
      const geometry = geometryOf(tiles, tile)
      const lights: Light[] = []
      if (Math.abs(tile.x - this.camera.x) + Math.abs(tile.y - this.camera.y) < CANDLE_RADIUS + 1) lights.push(candleLight)
      for (const torch of geometry.torches) {
        lights.push({ x: torch.x, y: torch.y, h: torch.height + 0.12, power: 0.6 + wave(time * 7, torch.seed) * 0.12, radius: 0.95 })
      }
      if (sameCell(other.cell, tile)) lights.push({ ...standingSpot(tile, 1 - state.current), h: 0.2, power: 0.6, radius: 1 })
      for (const dir of DIRS) {
        const next = neighbour(tile, dir)
        if (passageAt(tiles, tile, dir) !== 'open') continue
        const glow = (tileAt(tiles, next)!.lit ? 0.34 : 0) + (sameCell(other.cell, next) ? 0.3 : 0)
        if (glow > 0) {
          lights.push({ x: (tile.x + next.x) / 2, y: (tile.y + next.y) / 2, h: 0.25, power: glow, radius: 0.75 })
        }
      }
      const fresh = phase.name === 'walk' && phase.placed && sameCell(phase.to, tile)
      return { tile, geometry, lights, reveal: fresh ? clamp01(elapsed / REVEAL_MS) : 1 }
    })
  }

  private lightAt(lights: readonly Light[], x: number, y: number, h: number): number {
    let sum = 0
    for (const light of lights) {
      const k = 1 - Math.hypot(x - light.x, y - light.y, h - light.h) / light.radius
      if (k > 0) sum += light.power * k * k * (3 - 2 * k)
    }
    return sum
  }

  /** Dla każdej kolumny ekranu: odległość do najbliższej ściany. */
  private castWalls(tiles: readonly VisibleTile[]): void {
    const center = this.buffer.width / 2
    for (const { geometry } of tiles) {
      for (const wall of geometry.walls) {
        let au = this.sideOf(wall.ax, wall.ay)
        let az = this.depthOf(wall.ax, wall.ay)
        let bu = this.sideOf(wall.bx, wall.by)
        let bz = this.depthOf(wall.bx, wall.by)
        if (az < 0.01 && bz < 0.01) continue
        if (az < 0.01) {
          au += ((bu - au) * (0.01 - az)) / (bz - az)
          az = 0.01
        } else if (bz < 0.01) {
          bu += ((au - bu) * (0.01 - bz)) / (az - bz)
          bz = 0.01
        }
        const ax = center + (this.focal * au) / az
        const bx = center + (this.focal * bu) / bz
        const from = Math.max(this.buffer.minX, Math.ceil(Math.min(ax, bx) - 0.5))
        const to = Math.min(this.buffer.maxX, Math.floor(Math.max(ax, bx) - 0.5))
        const span = bx - ax || 1e-6
        for (let column = from; column <= to; column++) {
          const t = (column + 0.5 - ax) / span
          const z = 1 / (1 / az + (1 / bz - 1 / az) * t)
          const slot = column - this.buffer.minX
          if (z < this.depth[slot]) this.depth[slot] = z
        }
      }
    }
  }

  private sprayFloor(view: VisibleTile, area: FloorArea): void {
    const { focal, horizon, camera, buffer } = this
    const width = area.maxX - area.minX
    const height = area.maxY - area.minY
    let farthest = -Infinity
    let nearest = Infinity
    for (const x of [area.minX, area.maxX]) {
      for (const y of [area.minY, area.maxY]) {
        const z = this.depthOf(x, y)
        farthest = Math.max(farthest, z)
        nearest = Math.min(nearest, z)
      }
    }
    // Bliżej niż dolna krawędź ekranu i tak nic nie widać.
    nearest = Math.max(nearest, NEAR, (focal * camera.eye) / (this.buffer.maxY - horizon))
    if (farthest < nearest) return

    const rate = FLOOR_DENSITY * focal * focal * camera.eye * width * height
    const count = Math.min(6000, rate / nearest ** 3)
    const center = buffer.width / 2
    for (let i = 0; i < count; i++) {
      // Mały losowy odchył psuje regularną siatkę, którą inaczej widać gołym okiem.
      const x = area.minX + fract(0.5 + i * PLASTIC_A + hash2(i, area.seed + 2) * 0.05) * width
      const y = area.minY + fract(0.5 + i * PLASTIC_B + hash2(i, area.seed + 3) * 0.05) * height
      const z = this.depthOf(x, y)
      if (z < nearest || i * z * z * z > rate) continue
      const sx = center + (focal * this.sideOf(x, y)) / z
      if (sx < this.buffer.minX || sx > this.buffer.maxX || !this.isOpen(sx, z)) continue
      const noise = hash2(i, area.seed)
      // Drobiny leżą kępkami: miejscami gęsto, miejscami prawie wcale.
      const patch = hash2(Math.floor(x * 9) * 57 + 3, Math.floor(y * 9) * 91)
      const light = this.lightAt(view.lights, x, y, 0)
      if (noise > view.reveal || noise > light * 2.1 || noise > 0.35 + patch * 0.85) continue
      const tone = hash2(i, area.seed + 1)
      const color = earth(light, tone)
      const px = Math.floor(sx)
      const py = Math.floor(horizon + (focal * camera.eye) / z)
      const dash = tone < 0.5 ? 1 : tone < 0.84 ? 2 : 3
      for (let d = 0; d < dash; d++) if (this.isOpen(px + d, z)) buffer.set(px + d, py, color)
    }
  }

  private sprayStructure(view: VisibleTile): void {
    for (const wall of view.geometry.walls) {
      this.sprayWall(view, wall)
      this.sprayEdge(view, wall.ax, wall.ay, 0, wall.bx, wall.by, 0, wall.seed, EDGE_DENSITY, stone)
    }
    for (const pillar of view.geometry.pillars) {
      this.sprayEdge(view, pillar.x, pillar.y, 0, pillar.x, pillar.y, WALL_TOP, pillar.seed, EDGE_DENSITY, stone)
    }
    for (const line of view.geometry.lines) {
      const mark = line.kind === 'mark'
      this.sprayEdge(view, line.ax, line.ay, 0, line.bx, line.by, 0, line.seed, mark ? 0.45 : SILL_DENSITY, mark ? blood : stone)
    }
  }

  /**
   * Odcinek w przestrzeni „psiknięty" punktami. Punkty mają stałe miejsca, a im
   * bliżej podchodzimy, tym więcej ich widać – gęstość na ekranie jest stała.
   */
  private sprayEdge(
    view: VisibleTile,
    ax: number,
    ay: number,
    ah: number,
    bx: number,
    by: number,
    bh: number,
    seed: number,
    density: number,
    ramp: Ramp,
  ): void {
    const { focal, horizon, camera, buffer } = this
    const au = this.sideOf(ax, ay)
    const az = this.depthOf(ax, ay)
    const du = this.sideOf(bx, by) - au
    const dz = this.depthOf(bx, by) - az
    if (az < NEAR && az + dz < NEAR) return
    const speed = Math.hypot(du * az - au * dz, (ah - bh) * az - (camera.eye - ah) * dz)
    const rate = density * focal * speed
    const nearest = Math.max(NEAR, Math.min(az, az + dz))
    const count = Math.min(700, rate / (nearest * nearest))
    const center = buffer.width / 2
    const offset = hash2(seed, 7)
    for (let i = 0; i < count; i++) {
      const t = fract(offset + i * GOLDEN)
      const z = az + dz * t
      if (z < NEAR || i * z * z > rate) continue
      const sx = center + (focal * (au + du * t)) / z
      if (sx < this.buffer.minX - 2 || sx > this.buffer.maxX + 2 || !this.isOpen(sx, z)) continue
      const h = ah + (bh - ah) * t
      const sy = horizon + (focal * (camera.eye - h)) / z
      if (sy < this.buffer.minY - 2 || sy > this.buffer.maxY + 2) continue
      const noise = hash2(i, seed)
      const light = this.lightAt(view.lights, ax + (bx - ax) * t, ay + (by - ay) * t, h)
      if (noise > view.reveal || noise > light * 2.4) continue
      const jx = hash2(i, seed + 101)
      const jy = hash2(i, seed + 202)
      const px = Math.floor(sx) + (jx < 0.2 ? -1 : jx > 0.8 ? 1 : 0)
      const py = Math.floor(sy) + (jy < 0.14 ? -1 : jy > 0.86 ? 1 : 0)
      buffer.set(px, py, ramp(light, jy))
      if (jx > 0.3 && jx < 0.46) buffer.set(px + 1, py, ramp(light, jx))
    }
  }

  /** Rzadkie drobiny na ścianie układają się w zarys cegieł; zawał to gęste kamienie. */
  private sprayWall(view: VisibleTile, wall: Wall): void {
    const { focal, horizon, camera, buffer } = this
    const au = this.sideOf(wall.ax, wall.ay)
    const az = this.depthOf(wall.ax, wall.ay)
    const du = this.sideOf(wall.bx, wall.by) - au
    const dz = this.depthOf(wall.bx, wall.by) - az
    if (az < NEAR && az + dz < NEAR) return
    const length = Math.hypot(wall.bx - wall.ax, wall.by - wall.ay)
    if (length < 0.05) return
    const top = wall.rubble ? 0.42 : 1.1
    const facing = Math.abs(au * dz - az * du)
    const rate = (wall.rubble ? RUBBLE_DENSITY : WALL_DENSITY) * focal * focal * facing * top
    const nearest = Math.max(facing / length / 1.6, NEAR, Math.min(az, az + dz))
    const count = Math.min(1400, rate / nearest ** 3)
    const center = buffer.width / 2
    for (let i = 0; i < count; i++) {
      let t = fract(0.5 + i * PLASTIC_A)
      let h = fract(0.5 + i * PLASTIC_B) * top
      const kind = hash2(i, wall.seed + 31)
      if (!wall.rubble) {
        const row = Math.round(h / 0.1)
        if (kind < 0.62) h = row * 0.1
        else if (kind < 0.9) t = clamp01((Math.round((t * length) / 0.18 + (row % 2) / 2) - (row % 2) / 2) * (0.18 / length))
      } else if (kind < h / top) continue
      const z = az + dz * t
      if (z < NEAR || i * z * z * z > rate) continue
      const sx = center + (focal * (au + du * t)) / z
      if (sx < this.buffer.minX || sx > this.buffer.maxX || !this.isOpen(sx, z)) continue
      const sy = horizon + (focal * (camera.eye - h)) / z
      if (sy < this.buffer.minY || sy > this.buffer.maxY) continue
      const noise = hash2(i, wall.seed + 5)
      const light = this.lightAt(view.lights, wall.ax + (wall.bx - wall.ax) * t, wall.ay + (wall.by - wall.ay) * t, h)
      if (noise > view.reveal || noise > light * 1.9) continue
      const tone = hash2(i, wall.seed + 6)
      const color = wall.rubble ? gravel(light, tone) : mortar(light, tone)
      const px = Math.floor(sx)
      buffer.set(px, Math.floor(sy), color)
      if (tone > 0.6) buffer.set(px + 1, Math.floor(sy), color)
    }
  }

  /** Obiekty rysujemy od najdalszego, żeby bliższe je zasłaniały. */
  private drawObjects(state: GameState, tiles: readonly VisibleTile[], elapsed: number, time: number): void {
    const queue: { z: number; draw: () => void }[] = []

    const add = (
      view: VisibleTile,
      x: number,
      y: number,
      height: number,
      unit: number,
      draw: (options: BrushOptions) => void,
      glow = 0,
    ) => {
      const z = this.depthOf(x, y)
      if (z < 0.1) return
      const options: BrushOptions = {
        x: this.buffer.width / 2 + (this.focal * this.sideOf(x, y)) / z,
        y: this.horizon + (this.focal * (this.camera.eye - height)) / z,
        scale: (this.focal / z) * unit,
        seed: 11,
        light: clamp01(Math.max(glow, this.lightAt(view.lights, x, y, height + 0.1) * 1.9)),
        visible: (column) => this.isOpen(column, z - 0.03),
      }
      queue.push({ z, draw: () => draw(options) })
    }

    const { phase } = state
    const here = originOf(state)
    const otherIndex = state.current === 0 ? 1 : 0
    const other = state.players[otherIndex]

    for (const view of tiles) {
      const { tile, geometry } = view
      const active = sameCell(tile, here)

      if (view.reveal > 0.7) {
        for (const torch of geometry.torches) {
          add(view, torch.x, torch.y, torch.height, 0.0135, (o) => drawTorch(this.buffer, o, time, torch.seed), 1)
        }
      }

      if (view.reveal === 1) {
        for (const stone of geometry.stones) {
          add(view, stone.x, stone.y, stone.height, stone.size, (o) => drawStone(this.buffer, o, stone.seed))
        }
      }

      if (tile.chest) {
        const opening = active && phase.name === 'chestOpen'
        const open = tile.chest === 'closed' ? 0 : opening ? smooth(elapsed / 550) : 1
        const appear = active && phase.name === 'event' ? smooth(elapsed / 800) : 1
        const unit = 0.25 / CHEST_WIDTH
        add(view, tile.x, tile.y, 0, unit, (o) => {
          drawChest(this.buffer, { ...o, light: o.light! * appear }, open, time)
          if (active && tile.chest === 'closed') this.addHotspot('chest', o, CHEST_WIDTH / 2, 28)
          if (opening) {
            drawBurst(this.buffer, o.x, o.y - 18 * o.scale, elapsed / 1100, 77, {
              count: 90,
              reach: this.buffer.height * 0.42,
              fall: this.buffer.height * 0.2,
              colors: [C.yellow, C.orange, C.white, C.yellow, C.gold],
            })
          }
        })
      }

      tile.items.forEach((_, index) => {
        const flying = active && phase.name === 'ratDead'
        const unit = 0.13 / KEY_WIDTH
        if (!flying) {
          add(view, tile.x + index * 0.09, tile.y, 0, unit, (o) => {
            // Klucz połyskuje, żeby było widać, że można go podnieść.
            drawKey(this.buffer, { ...o, light: 1 })
            if (Math.floor(time * 3) % 5 === 0) this.sparkle(o.x + 4 * o.scale, o.y - 5 * o.scale)
            if (active) this.addHotspot('item', o, KEY_WIDTH / 2, 12)
          })
          return
        }
        // Łuk na tyle niski, żeby klucz nie chował się za napisem, a na koniec mały podskok.
        const flight = DURATION.ratDead * 0.68
        const t = clamp01(elapsed / flight)
        const hop = Math.sin(clamp01((elapsed - flight) / 200) * Math.PI) * 0.03
        const arc = Math.sin(t * Math.PI) * 0.19 + (1 - t) * 0.1 + hop
        add(
          view,
          tile.x + this.fx * 0.1 * (1 - t),
          tile.y + this.fy * 0.1 * (1 - t),
          Math.max(0, arc),
          unit,
          (o) => drawKey(this.buffer, { ...o, light: 1 }, (1 - t) * 9),
          1,
        )
      })

      if (tile.rat || (active && phase.name === 'ratDead')) this.addRat(add, view, phase, active, elapsed, time)

      // Drugi gracz (w wąskim korytarzu na tej samej płytce stoi tuż obok, poza kadrem).
      if (sameCell(other.cell, tile) && !(active && tile.kind === 'corridor')) {
        const spot = standingSpot(tile, otherIndex)
        const look = PLAYER_LOOKS[otherIndex]
        const unit = 0.36 / FIGURE_HEIGHT
        if (other.downed) add(view, spot.x, spot.y, 0, unit * 1.1, (o) => drawFallen(this.buffer, o, look))
        else add(view, spot.x, spot.y, 0, unit, (o) => drawAdventurer(this.buffer, o, look, time), 0.8)
      }
    }

    queue.sort((a, b) => b.z - a.z)
    for (const object of queue) object.draw()
  }

  /** Poza i miejsce szczura w każdej chwili walki. */
  private addRat(
    add: (
      view: VisibleTile,
      x: number,
      y: number,
      height: number,
      unit: number,
      draw: (options: BrushOptions) => void,
      glow?: number,
    ) => void,
    view: VisibleTile,
    phase: Phase,
    active: boolean,
    elapsed: number,
    time: number,
  ): void {
    const unit = 0.33 / RAT_WIDTH
    let ahead = 0
    let side = 0
    let lift = 0
    let jaw = 0.18 + Math.max(0, Math.sin(time * 2.2)) * 0.2
    let hurt = false
    let fade = 1
    let eyesOnly = false

    if (active) {
      ahead = 0.1
      const e = clamp01(elapsed / (phaseDuration(phase) ?? 1))
      const leap = Math.sin(clamp01(elapsed / DURATION.dodgeResult) * Math.PI)
      switch (phase.name) {
        case 'event': {
          eyesOnly = elapsed < 480
          const jump = clamp01((elapsed - 480) / 380)
          ahead = 0.34 - 0.24 * smooth(jump)
          lift = Math.sin(jump * Math.PI) * 0.09
          if (elapsed > 860) jaw = 0.5 + Math.sin(elapsed * 0.02) * 0.5
          break
        }
        case 'dodge':
          ahead = 0.1 - 0.07 * e
          jaw = 0.35 + e * 0.65
          side = Math.sin(elapsed * 0.02) * 0.006 * (1 + e * 2)
          break
        case 'dodgeResult':
          jaw = 1
          if (phase.outcome === 'dodged') {
            // Skacze obok, gdy kamera uchyla się w przeciwną stronę.
            ahead = 0.06 - leap * 0.2
            side = leap * 0.17 * (phase.attack % 2 ? -1 : 1)
            lift = leap * 0.12
          } else {
            ahead = 0.06 - 0.16 * smooth(elapsed / 160)
          }
          break
        case 'playerHit':
          ahead = 0.1 + Math.sin(clamp01(elapsed / 420) * Math.PI) * 0.09
          hurt = elapsed < 260
          break
        case 'ratHit': {
          const bite = Math.sin(clamp01(elapsed / 480) * Math.PI)
          ahead = 0.1 - bite * 0.2
          jaw = 0.3 + bite * 0.7
          if (phase.face === 0) side = bite * 0.2
          break
        }
        case 'ratDead':
          fade = 1 - clamp01(elapsed / 420)
          hurt = elapsed < 160
          break
      }
    }

    const x = view.tile.x + this.fx * ahead - this.fy * side
    const y = view.tile.y + this.fy * ahead + this.fx * side
    if (fade > 0) {
      add(
        view,
        x,
        y,
        lift,
        unit,
        (o) => {
          // Z ciemności widać najpierw same oczy.
          if (eyesOnly || (!active && o.light! < 0.3)) drawRatEyes(this.buffer, { ...o, light: 1 })
          else drawRat(this.buffer, { ...o, light: active ? fade : o.light, seed: 11 + Math.floor(time * 4) }, { jaw, time, hurt })
        },
        active ? 1 : 0,
      )
    }
    if (active && (phase.name === 'ratDead' || (phase.name === 'playerHit' && elapsed < 700))) {
      const dead = phase.name === 'ratDead'
      add(
        view,
        x,
        y,
        0.1,
        unit,
        (o) =>
          drawBurst(this.buffer, o.x, o.y, elapsed / (dead ? 900 : 600), dead ? 41 : 43, {
            count: dead ? 150 : 30 + (phase.name === 'playerHit' ? phase.face * 10 : 0),
            reach: this.buffer.height * (dead ? 0.5 : 0.34),
            fall: this.buffer.height * 0.35,
            colors: dead ? [C.greyMid, C.red, C.grey, C.pink, C.greyDark, C.red] : [C.red, C.rose, C.red, C.white],
          }),
        1,
      )
    }
  }

  private sparkle(x: number, y: number): void {
    const px = Math.round(x)
    const py = Math.round(y)
    this.buffer.set(px, py, C.white)
    for (const d of [-1, 1]) {
      this.buffer.set(px + d, py, C.yellow)
      this.buffer.set(px, py + d, C.yellow)
    }
  }

  private addHotspot(kind: Hotspot['kind'], o: BrushOptions, halfWidth: number, height: number): void {
    this.hotspots.push({
      kind,
      left: o.x - halfWidth * o.scale - 2,
      right: o.x + halfWidth * o.scale + 2,
      top: o.y - height * o.scale - 2,
      bottom: o.y + 4,
    })
  }

  hotspotAt(x: number, y: number): Hotspot | undefined {
    return this.hotspots.find((spot) => x >= spot.left && x <= spot.right && y >= spot.top && y <= spot.bottom)
  }

  private drawHand(state: GameState, elapsed: number, time: number): void {
    const { phase } = state
    if (currentPlayer(state).downed || phase.name === 'title') return
    const { width, height } = this.buffer
    let drop = Math.sin(time * 1.7) * 0.6 + Math.abs(this.camera.stride) * 2.4
    if (phase.name === 'turnIntro') drop += (1 - smooth((elapsed - 500) / 700)) * 50
    if (phase.name === 'retreat') drop += 12
    const scale = height / 118
    const x = Math.round(width * 0.5 + Math.min(width * 0.27, height * 0.56) + this.camera.stride * 1.6)
    const y = Math.round(height - 6 * scale + drop * scale)
    drawCandleHand(this.buffer, { x, y, scale, seed: 23 }, PLAYER_LOOKS[state.current], time)
    // Poświata: pojedyncze iskry wokół płomienia.
    const beat = Math.floor(time * 5)
    for (let i = 0; i < 9; i++) {
      const angle = hash2(i, beat) * Math.PI * 2
      const reach = (7 + hash2(i, beat + 50) * 11) * scale
      this.buffer.set(
        Math.round(x + Math.cos(angle) * reach),
        Math.round(y - 45 * scale + Math.sin(angle) * reach),
        i % 3 ? C.gold : C.orange,
      )
    }
  }

  private drawOverlay(state: GameState, elapsed: number): void {
    const { phase, phaseId } = state
    const boil = Math.floor(elapsed / 90)
    switch (phase.name) {
      case 'turnIntro':
        this.buffer.dissolve(smooth((elapsed - 350) / 900), phaseId)
        break
      case 'ratHit':
        if (phase.face > 0) this.buffer.vignette(C.red, (1 - clamp01(elapsed / 800)) * (0.7 + phase.face * 0.5), boil)
        break
      case 'dodgeResult':
        if (phase.outcome !== 'dodged') this.buffer.vignette(C.red, 0.35, boil)
        break
      case 'retreat':
        this.buffer.vignette(C.red, 0.9, boil)
        break
      case 'fall':
        this.buffer.vignette(C.red, 0.9 * (1 - clamp01(elapsed / DURATION.fall)), boil)
        break
    }
  }
}

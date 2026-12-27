import { DURATION, FEAR_MAX } from '../game/config.ts'
import { cellKey, neighbour, passageAt, sameCell, tileAt } from '../game/dungeon.ts'
import { currentPlayer, currentTile, isCombat } from '../game/reducer.ts'
import type { Cell, GameState, Phase, Tile, Tiles } from '../game/types.ts'
import { Camera, GUST, PICKUP, RELIGHT, REVEAL_MS, smooth, UNLOCK_REACH, walkProgress } from './camera.ts'
import { bladeTarget, BLOOD, drawBlade, drawClaws, DUST, ratStance, type BladePose } from './combat.ts'
import { drawBurst, drawEmber, drawGale, drawSparkle, drawWick } from './effects.ts'
import { geometryOf, type Door, type Prop } from './geometry.ts'
import { Gpu, type Halo, type Mood, type Puff } from './gpu.ts'
import { drawCoat, drawFreeHand, drawPocket, POCKET } from './hands.ts'
import { flameOf, shadowsFrom, type Light } from './lights.ts'
import { C, PLAYER_LOOKS } from './palette.ts'
import { Raycaster, type Eye, type Shade, type VisibleTile } from './raycast.ts'
import { DATA } from './shaders.ts'
import { hash2, PixelBuffer, Stamp, wave, type BrushOptions } from './spray.ts'
import {
  CHEST_WIDTH,
  drawAdventurer,
  drawCandleHand,
  drawChest,
  drawFallen,
  drawKey,
  drawProp,
  drawRat,
  drawRatEyes,
  drawStone,
  drawTorch,
  FIGURE_HEIGHT,
  KEY_WIDTH,
  PROP_UNIT,
  RAT_WIDTH,
} from './sprites.ts'
import { View } from './view.ts'
import { DREAD, drawLurkingEyes, drawWatcher, visionNow, WATCHER_HEIGHT } from './visions.ts'

// Rzut na ekran, w ułamkach wysokości obrazu.
const FOCAL = 0.76
const HORIZON = 0.32
/** Dłonie i efekty mierzymy w jednostkach: tyle ich mieści się na wysokość ekranu. */
const HAND_UNITS = 118

/** Na monitorach 120 Hz i szybszych wystarczy rysować co drugą klatkę. */
const MIN_FRAME_MS = 9.5
/** Tyle płytek w przód sięga wzrok; dalszą, o ile nic w niej nie świeci, kryje aura. */
const SIGHT = 2
const MAX_STEPS = 7
const CANDLE_REACH = 2.7
const TORCH_REACH = 1.45
/** Promień czerwonego kręgu na płytce startowej. */
const CIRCLE = 0.262

const fract = (v: number): number => v - Math.floor(v)
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

export interface Hotspot {
  kind: 'item' | 'chest'
  left: number
  right: number
  top: number
  bottom: number
}

/** Dokłada obiekt do kolejki: miejsce w lochu, skala i rysunek. */
type Add = (
  view: VisibleTile,
  x: number,
  y: number,
  height: number,
  unit: number,
  draw: (options: BrushOptions) => void,
  extra?: { glow?: number; bias?: number },
) => void

/** Skąd patrzy aktywny gracz i dokąd właśnie idzie. */
function journeyOf(state: GameState): { from: Cell; to: Cell } {
  const { phase } = state
  if (phase.name === 'walk') return { from: phase.from, to: phase.to }
  if (phase.name === 'retreat') return { from: phase.path[phase.step], to: phase.path[phase.step + 1] }
  const { cell } = currentPlayer(state)
  return { from: cell, to: cell }
}

/** Gdzie na płytce stoi gracz, który teraz nie ma tury. */
function standingSpot(tile: Tile, index: number): Cell {
  if (tile.kind === 'corridor') return tile
  const s = index === 0 ? -1 : 1
  return { x: tile.x + 0.27 * s, y: tile.y + 0.27 * s }
}

/** Płytki w zasięgu wzroku: dwie w przód, a dalej tylko te, w których coś świeci. */
function inSight(tiles: Tiles, from: Cell, glows: (tile: Tile) => boolean): Set<string> {
  const start = tileAt(tiles, from)!
  const steps = new Map<string, number>([[cellKey(from), 0]])
  const queue = [start]
  for (const tile of queue) {
    const step = steps.get(cellKey(tile))! + 1
    if (step > MAX_STEPS) continue
    for (const { dir } of geometryOf(tiles, tile).doors) {
      const cell = neighbour(tile, dir)
      const key = cellKey(cell)
      if (steps.has(key) || passageAt(tiles, tile, dir) !== 'open') continue
      const next = tileAt(tiles, cell)!
      if (step > SIGHT && !glows(next)) continue
      steps.set(key, step)
      queue.push(next)
    }
  }
  return new Set(steps.keys())
}

export class SceneRenderer {
  readonly camera = new Camera()
  /** Miejsca na ekranie, w które można kliknąć (klucz na podłodze, skrzynia). */
  hotspots: Hotspot[] = []

  private readonly canvas: HTMLCanvasElement
  private gpu: Gpu | null
  private readonly view = new View()
  private readonly rays = new Raycaster()
  /** Pierwszy plan: dłonie, ślady pazurów, pył. */
  private front = new PixelBuffer(1, 1)
  private readonly candleStamp = new Stamp()
  private eye: Eye = { x: 0, y: 0, h: 0, fx: 0, fy: -1, focal: 1, horizon: 0, center: 0 }
  private phaseId = -1
  private phaseStart = 0
  private last = 0
  /** Strach aktywnego gracza (0–1), wygładzony w czasie. */
  private dread = 0
  /** Na ile wzrok przywykł do ciemności, odkąd zgasła świeca (0–1). */
  private night = 0
  private owner = -1
  private blade: BladePose | null = null

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.gpu = new Gpu(canvas)
    // System może na chwilę odebrać kartę graficzną (uśpienie, nowy sterownik).
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault()
      this.gpu = null
    })
    canvas.addEventListener('webglcontextrestored', () => {
      this.gpu = new Gpu(canvas)
      this.gpu.resize(this.front.width, this.front.height)
    })
  }

  resize(width: number, height: number): void {
    this.canvas.width = width
    this.canvas.height = height
    this.front = new PixelBuffer(width, height)
    this.gpu?.resize(width, height)
    this.last = 0
  }

  render(state: GameState, now: number): void {
    const { gpu, camera, front, view, rays } = this
    if (!gpu || now - this.last < MIN_FRAME_MS) return
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    if (state.phaseId !== this.phaseId) {
      this.phaseId = state.phaseId
      this.phaseStart = now
    }
    const elapsed = now - this.phaseStart
    const time = now / 1000

    const player = currentPlayer(state)
    const fear = player.fear / FEAR_MAX
    const flame = flameLevel(state, elapsed, time)
    const night = 1 - Math.min(1, flame * 1.6)
    if (this.owner === state.current) {
      this.dread += (fear - this.dread) * (1 - Math.exp(-dt * 2.5))
      // Oczy przyzwyczajają się do mroku powoli, a oślepia je światło od razu.
      this.night += (night - this.night) * (1 - Math.exp(-dt * (night > this.night ? 1.3 : 9)))
    } else {
      this.dread = fear
      this.night = night
    }
    if (fear === 1 && this.dread > 0.985) this.dread = 1
    this.owner = state.current

    camera.update(state, elapsed, dt, time)
    view.frame(front.width, front.height, camera.roll)
    this.eye = {
      x: camera.x,
      y: camera.y,
      h: camera.eye,
      fx: Math.sin(camera.yaw),
      fy: -Math.cos(camera.yaw),
      focal: front.height * FOCAL,
      horizon: front.height * (HORIZON - camera.tilt),
      center: front.width / 2,
    }
    this.hotspots = []

    const tiles = this.collect(state, elapsed, time, flame)
    rays.scan(view, this.eye, tiles)
    const mood = this.moodOf(state, elapsed, time)
    const puffs = tiles.flatMap((visible) => visible.veils.flatMap((veil) => this.puffsOf(visible, veil, time)))
    puffs.sort((a, b) => b.z - a.z)
    gpu.drawWorld(view, this.eye, tiles, rays.faces, this.halos(tiles, state, time, flame), puffs, mood)

    this.drawObjects(state, tiles, elapsed, time)
    front.clear()
    this.drawFront(state, elapsed, dt, time, flame)
    gpu.finish(view, front, mood)
  }

  /** Strach, wiatr, krew na brzegach ekranu i inne rzeczy, które zmieniają cały obraz. */
  private moodOf(state: GameState, elapsed: number, time: number): Mood {
    const { phase } = state
    const { dread, camera, front } = this
    const fighting = isCombat(phase)
    const fading = (length: number) => 1 - clamp01(elapsed / length)
    let circle = currentPlayer(state).candle ? 0 : 0.34
    if (phase.name === 'relight') circle = 0.34 + Math.sin(clamp01(elapsed / DURATION.relight) * Math.PI) * 1.1
    const mood: Mood = {
      time,
      dread,
      circle,
      night: this.night,
      roll: camera.roll,
      waves: fighting ? 0 : Math.max(0, dread - DREAD.waves) * 3.4 * (front.height / HAND_UNITS),
      tunnel: phase.name === 'title' ? 0 : fighting ? dread * 0.6 : dread,
      red: 0,
      violet: 0,
      shown: 1,
      gale: galeOf(state, elapsed),
    }
    switch (phase.name) {
      case 'turnIntro':
        mood.shown = smooth((elapsed - 350) / 900)
        break
      case 'ratHit':
        if (phase.face > 0) mood.red = fading(900) * (0.75 + phase.face * 0.35)
        break
      case 'dodgeResult':
        if (phase.outcome !== 'dodged') mood.red = 0.45
        break
      case 'panic':
        mood.violet = 1.1 * fading(1400)
        mood.red = 0.8 * fading(900)
        break
      case 'retreat':
        mood.red = 0.9
        break
      case 'fall':
        mood.red = 0.9 * fading(DURATION.fall)
        break
    }
    return mood
  }

  // ---------- Co widać i co świeci ----------

  private collect(state: GameState, elapsed: number, time: number, flame: number): VisibleTile[] {
    const { phase, tiles } = state
    const { from, to } = journeyOf(state)
    const other = state.players[state.current === 0 ? 1 : 0]
    const shining = other.candle && !other.downed
    const glows = (tile: Tile) => tile.lit || (shining && sameCell(other.cell, tile))
    const before = inSight(tiles, from, glows)
    const after = sameCell(from, to) ? before : inSight(tiles, to, glows)
    const progress = phase.name === 'walk' ? walkProgress(phase.placed, elapsed) : smooth(elapsed / DURATION.retreatStep)

    const own: Light[] = flame > 0.01 ? [this.candle(state, elapsed, time, flame)] : []
    return [...new Set([...before, ...after])].slice(0, DATA.maxTiles).map((key) => {
      const tile = tiles[key]
      const geometry = geometryOf(tiles, tile)
      const fresh = phase.name === 'walk' && phase.placed && sameCell(phase.to, tile)
      const lights = [...own]
      // Światło odbite od ścian czuć tylko tam, gdzie naprawdę płoną pochodnie.
      const ambient = tile.lit ? 0.07 : 0
      const torchesOf = (source: Tile) => {
        const { torches } = geometryOf(tiles, source)
        const power = (source.kind === 'chamber' ? 1.5 : 0.8) / Math.sqrt(torches.length || 1)
        for (const torch of torches) {
          const fire = flameOf(torch)
          lights.push({
            ...fire,
            power: power * (0.86 + wave(time * 7, torch.seed) * 0.28),
            core: 0.06,
            reach: TORCH_REACH,
            shadows: shadowsFrom(tiles, source, fire.x, fire.y),
          })
        }
      }
      if (tile.lit) torchesOf(tile)
      const shades: Shade[] = []
      if (shining) {
        for (const source of [tile, ...geometry.doors.map((door) => neighbour(tile, door.dir))]) {
          if (!sameCell(source, other.cell)) continue
          const spot = standingSpot(tileAt(tiles, source)!, 1 - state.current)
          const shadows = shadowsFrom(tiles, source, spot.x, spot.y)
          lights.push({ ...spot, h: 0.26, power: 0.8 + wave(time * 6, 5) * 0.2, core: 0.05, reach: TORCH_REACH, shadows })
        }
      }
      if (phase.name === 'relight' && tile.x === 0 && tile.y === 0) {
        // Krąg na chwilę rozbłyska czerwonym ogniem.
        const flare = Math.sin(clamp01(elapsed / DURATION.relight) * Math.PI)
        lights.push({ x: 0, y: 0, h: 0.07, power: flare * (1.1 + wave(time * 9, 8) * 0.5), core: 0.05, reach: 1, shadows: null })
      }
      const veils: Door[] = []
      for (const door of geometry.doors) {
        const cell = neighbour(tile, door.dir)
        const passage = passageAt(tiles, tile, door.dir)
        if (passage === 'dark') veils.push(door)
        if (passage !== 'open') continue
        const next = tileAt(tiles, cell)!
        if (next.lit) torchesOf(next)
        if (!before.has(cellKey(cell)) && !after.has(cellKey(cell))) veils.push(door)
      }
      if (tile.rat || (sameCell(tile, to) && phase.name === 'ratDead')) shades.push({ x: tile.x + this.eye.fx * 0.1, y: tile.y + this.eye.fy * 0.1, r: 0.2 })
      if (tile.chest) shades.push({ x: tile.x, y: tile.y, r: 0.19 })
      if (sameCell(other.cell, tile)) shades.push({ ...standingSpot(tile, 1 - state.current), r: 0.13 })
      let reveal = 1
      if (fresh) reveal = clamp01(elapsed / REVEAL_MS)
      else if (!before.has(key)) reveal = progress
      return { tile, geometry, lights, ambient, reveal, veils, shades }
    })
  }

  /** Świeca w dłoni: drży, przygasa na widok szczura i ze strachu. */
  private candle(state: GameState, elapsed: number, time: number, flame: number): Light {
    const { phase } = state
    const { eye } = this
    let power = 3.7 + wave(time * 6, 1) * 0.7 - this.dread * (0.7 + wave(time * 13, 2) * 0.7)
    if (phase.name === 'event' && phase.event === 'rat') power *= 0.35 + 0.65 * smooth((elapsed - 350) / 400)
    if (currentPlayer(state).downed) power *= 0.6
    return {
      x: eye.x + eye.fx * 0.1 - eye.fy * 0.07,
      y: eye.y + eye.fy * 0.1 + eye.fx * 0.07,
      h: eye.h + (wave(time * 5, 4) - 0.5) * 0.02,
      power: power * flame,
      core: 0.1,
      reach: CANDLE_REACH,
      shadows: null,
    }
  }

  private halos(tiles: readonly VisibleTile[], state: GameState, time: number, flame: number): Halo[] {
    const { eye, rays, view, front } = this
    const out: Halo[] = []
    // Własna świeca jest tuż przy oku, więc jej poświata to stałe miejsce na ekranie.
    if (flame > 0.01 && !currentPlayer(state).downed && state.phase.name !== 'title') {
      const { x, y } = this.candleSpot()
      out.push({ x, y: y - 41 * (front.height / HAND_UNITS), radius: front.height * 0.42, power: (0.34 + wave(time * 6, 1) * 0.1) * flame })
    }
    const glow = (x: number, y: number, h: number, size: number, power: number) => {
      const z = rays.depthOf(x, y)
      if (z < 0.08) return
      const sx = eye.center + (eye.focal * rays.sideOf(x, y)) / z
      const sy = eye.horizon + (eye.focal * (eye.h - h)) / z
      if (view.isOpen(Math.floor(sx), Math.floor(sy), z - 0.09)) out.push({ x: sx, y: sy, radius: (size * eye.focal) / z, power })
    }
    const other = state.players[state.current === 0 ? 1 : 0]
    for (const { tile, geometry, reveal } of tiles) {
      if (reveal > 0.7) {
        for (const torch of geometry.torches) glow(torch.x, torch.y, torch.height + 0.13, 0.34, 0.5 + wave(time * 7, torch.seed) * 0.16)
      }
      if (other.candle && !other.downed && sameCell(other.cell, tile)) {
        const spot = standingSpot(tile, 1 - state.current)
        glow(spot.x, spot.y, 0.22, 0.24, 0.45)
      }
    }
    return out
  }

  /** Gdzie na ekranie jest dłoń ze świecą, gdy gracz stoi spokojnie. */
  private candleSpot(): { x: number; y: number } {
    const { width, height } = this.front
    return { x: width * 0.5 + Math.min(width * 0.27, height * 0.56), y: height - 6 * (height / HAND_UNITS) }
  }

  /** Jak mocno aura z pobliskiego przejścia kryje punkt (0–1). */
  private auraAt(visible: VisibleTile, x: number, y: number): number {
    let most = 0
    for (const { border } of visible.veils) {
      const d = Math.hypot(x - (border.ax + border.bx) / 2, y - (border.ay + border.by) / 2)
      most = Math.max(most, clamp01(1.25 - d / 0.3))
    }
    return most * 0.85
  }

  // ---------- Obiekty ----------

  /** Obiekty rysujemy od najdalszego, żeby bliższe je zasłaniały. */
  private drawObjects(state: GameState, tiles: readonly VisibleTile[], elapsed: number, time: number): void {
    const { view, eye, rays } = this
    const queue: { z: number; draw: () => void }[] = []

    const add: Add = (visible, x, y, height, unit, draw, { glow = 0, bias = 0.03 } = {}) => {
      const z = rays.depthOf(x, y)
      if (z < 0.1) return
      const options: BrushOptions = {
        x: eye.center + (eye.focal * rays.sideOf(x, y)) / z,
        y: eye.horizon + (eye.focal * (eye.h - height)) / z,
        scale: (eye.focal / z) * unit,
        seed: 11,
        light: clamp01(Math.max(glow, rays.glowAt(visible, x, y, height + 0.1) * 1.9)) * (glow === 1 ? 1 : 1 - this.auraAt(visible, x, y) * 0.8),
        visible: (px, py) => view.isOpen(px, py, z - bias),
      }
      queue.push({ z, draw: () => draw(options) })
    }

    const { phase } = state
    const here = journeyOf(state).from
    const otherIndex = state.current === 0 ? 1 : 0
    const other = state.players[otherIndex]

    for (const visible of tiles) {
      const { tile, geometry } = visible
      const active = sameCell(tile, here)

      if (visible.reveal > 0.7) {
        for (const torch of geometry.torches) {
          add(visible, torch.x, torch.y, torch.height, 0.0125, (o) => drawTorch(view, o, time, torch.seed), { glow: 1, bias: 0.08 })
        }
      }
      if (visible.reveal === 1) {
        for (const stone of geometry.stones) {
          add(visible, stone.x, stone.y, stone.height, stone.size, (o) => drawStone(view, o, stone.seed), { bias: 0.04 })
        }
        for (const item of geometry.props) this.addProp(add, visible, item, time)
      }
      if (tile.chest) this.addChest(add, visible, phase, active, elapsed, time)
      this.addItems(add, visible, phase, active, elapsed, time)
      if (tile.rat || (active && phase.name === 'ratDead')) this.addRat(add, visible, phase, active, elapsed, time)
      if (tile.x === 0 && tile.y === 0) this.addEmbers(state, visible, queue, elapsed, time)

      // Drugi gracz (w wąskim korytarzu na tej samej płytce stoi tuż obok, poza kadrem).
      if (sameCell(other.cell, tile) && !(active && tile.kind === 'corridor')) {
        const spot = standingSpot(tile, otherIndex)
        const look = PLAYER_LOOKS[otherIndex]
        const unit = 0.36 / FIGURE_HEIGHT
        if (other.downed) add(visible, spot.x, spot.y, 0, unit * 1.1, (o) => drawFallen(view, o, look))
        else add(visible, spot.x, spot.y, 0, unit, (o) => drawAdventurer(view, o, look, time, other.candle), { glow: other.candle ? 0.8 : 0.12 })
      }
    }
    if (!isCombat(phase) && phase.name !== 'title') this.addVisions(add, tiles, time)

    queue.sort((a, b) => b.z - a.z)
    for (const object of queue) object.draw()
  }

  private addProp(add: Add, visible: VisibleTile, { kind, x, y, height, seed }: Prop, time: number): void {
    add(visible, x, y, height, PROP_UNIT, (o) => drawProp(this.view, { ...o, seed }, kind, seed, time), { bias: 0.07 })
  }

  private addChest(add: Add, visible: VisibleTile, phase: Phase, active: boolean, elapsed: number, time: number): void {
    const { tile } = visible
    const { view, front } = this
    const opening = active && phase.name === 'chestOpen'
    const open = opening ? smooth(elapsed / 550) : 0
    // Pusta skrzynia rozsypuje się w pył.
    const left = DURATION.chestOpen - elapsed
    const solid = opening ? clamp01(left / 750) : active && phase.name === 'event' ? smooth(elapsed / 800) : 1
    add(visible, tile.x, tile.y, 0, 0.25 / CHEST_WIDTH, (o) => {
      const light = Math.max(o.light!, active ? 0.5 + 0.25 * (1 - this.night) : 0)
      drawChest(view, { ...o, light, solid }, open, time)
      if (active && tile.chest === 'closed') this.addHotspot('chest', o, CHEST_WIDTH / 2, 28)
      if (!opening) return
      const size = o.scale * 1.3
      drawBurst(view, o.x, o.y - 18 * o.scale, elapsed / 1100, 77, {
        count: 130,
        reach: front.height * 0.42,
        fall: front.height * 0.2,
        colors: [C.yellow, C.orange, C.white, C.yellow, C.gold],
        size,
      })
      drawBurst(view, o.x, o.y - 12 * o.scale, (750 - left) / 800, 78, {
        count: 170,
        reach: front.height * 0.26,
        fall: front.height * -0.12,
        colors: [C.brown, C.brownDark, C.greyDark, C.brownLight, C.night],
        size: size * 1.2,
      })
    })
  }

  private addItems(add: Add, visible: VisibleTile, phase: Phase, active: boolean, elapsed: number, time: number): void {
    const { tile } = visible
    const { view } = this
    const unit = 0.13 / KEY_WIDTH
    tile.items.forEach((_, index) => {
      if (active && phase.name === 'pickup' && index === 0 && elapsed > PICKUP.grab) return
      if (!(active && phase.name === 'ratDead')) {
        add(visible, tile.x + index * 0.09, tile.y, 0, unit, (o) => {
          // Klucz połyskuje, żeby było widać, że można go podnieść.
          drawKey(view, { ...o, light: 1 })
          const twinkle = Math.sin((time % 1.6) * 6)
          if (twinkle > 0 && time % 1.6 < 0.53) drawSparkle(view, o.x + 4 * o.scale, o.y - 5 * o.scale, o.scale * (0.5 + twinkle))
          if (active) this.addHotspot('item', o, KEY_WIDTH / 2, 12)
        })
        return
      }
      // Łuk na tyle niski, żeby klucz nie chował się za napisem, a na koniec mały podskok.
      const flight = DURATION.ratDead * 0.68
      const t = clamp01(elapsed / flight)
      const hop = Math.sin(clamp01((elapsed - flight) / 200) * Math.PI) * 0.03
      const arc = Math.sin(t * Math.PI) * 0.19 + (1 - t) * 0.1 + hop
      const { fx, fy } = this.eye
      add(
        visible,
        tile.x + fx * 0.1 * (1 - t),
        tile.y + fy * 0.1 * (1 - t),
        Math.max(0, arc),
        unit,
        (o) => drawKey(view, { ...o, light: 1 }, (1 - t) * 9),
        { glow: 1 },
      )
    })
  }

  private addRat(add: Add, visible: VisibleTile, phase: Phase, active: boolean, elapsed: number, time: number): void {
    const { view, front, night } = this
    const { fx, fy } = this.eye
    const unit = 0.33 / RAT_WIDTH
    const stance = ratStance(active ? phase : { name: 'explore' }, elapsed, time, visible.tile.rat?.hp ?? 0)
    const ahead = active ? stance.ahead : 0
    const x = visible.tile.x + fx * ahead - fy * stance.side
    const y = visible.tile.y + fy * ahead + fx * stance.side
    if (stance.solid > 0) {
      add(
        visible,
        x,
        y,
        stance.lift,
        unit,
        (o) => {
          // Bez świecy szczur jest ledwie cieniem, z którego świecą oczy.
          const light = active ? Math.max(o.light!, 1 - night * 0.52) : o.light!
          if (stance.eyesOnly || (!active && light < 0.3)) drawRatEyes(view, { ...o, light: 1 })
          else drawRat(view, { ...o, light, solid: stance.solid, turn: stance.turn, stretch: stance.stretch }, { ...stance, time })
        },
        { glow: active ? 0.4 : 0 },
      )
    }
    if (!active || (phase.name !== 'ratDead' && phase.name !== 'playerHit')) return
    const strong = phase.name === 'playerHit' ? phase.face : 0
    add(
      visible,
      x,
      y,
      0.1,
      unit,
      (o) => {
        if (strong > 0) {
          drawBurst(view, o.x, o.y, elapsed / 720, 43, {
            count: 26 + strong * 14,
            reach: front.height * (0.24 + strong * 0.035),
            fall: front.height * 0.42,
            colors: BLOOD,
            size: o.scale * (1.2 + strong * 0.22),
          })
          if (elapsed < 170) drawSparkle(view, o.x, o.y - 6 * o.scale, o.scale * (3 + strong * 1.2) * (1 - elapsed / 190))
        } else {
          // Ciało rozpada się w kłąb kurzu.
          drawBurst(view, o.x + 8 * o.scale, o.y, (elapsed - 80) / 950, 41, {
            count: 210,
            reach: front.height * 0.36,
            fall: front.height * -0.1,
            colors: DUST,
            size: o.scale * 1.9,
          })
        }
      },
      { glow: 1, bias: 0.1 },
    )
  }

  /** Iskry nad czerwonym kręgiem: wołają gracza ze zgaszoną świecą i strzelają w górę przy zapalaniu. */
  private addEmbers(state: GameState, visible: VisibleTile, queue: { z: number; draw: () => void }[], elapsed: number, time: number): void {
    const { phase } = state
    const lighting = phase.name === 'relight'
    if (currentPlayer(state).candle && !lighting) return
    const { view, rays, eye, front } = this
    const flare = lighting ? Math.sin(clamp01(elapsed / DURATION.relight) * Math.PI) : 0
    const count = Math.round(16 + flare * 70)
    queue.push({
      z: Math.max(0.1, rays.depthOf(visible.tile.x, visible.tile.y)),
      draw: () => {
        for (let i = 0; i < count; i++) {
          const cycle = time * (0.28 + hash2(i, 92) * 0.3 + flare * 0.25) + hash2(i, 91)
          const age = fract(cycle)
          const angle = hash2(i + Math.floor(cycle) * 7, 93) * Math.PI * 2
          const x = Math.cos(angle) * CIRCLE + Math.sin(time * 2 + i) * 0.012
          const y = Math.sin(angle) * CIRCLE
          const z = rays.depthOf(x, y)
          if (z < 0.12) continue
          const px = eye.center + (eye.focal * rays.sideOf(x, y)) / z
          const py = eye.horizon + (eye.focal * (eye.h - age * (0.16 + flare * 0.2))) / z
          // Iskry tuż przy oku nie rosną w nieskończoność.
          const size = Math.min((0.007 * eye.focal) / z, front.height * 0.011)
          if (view.isOpen(Math.floor(px), Math.floor(py), z - 0.03)) drawEmber(view, px, py, size, age)
        }
      },
    })
  }

  /** Kłęby mroku, które wypływają z przejścia i rozchodzą się po pomieszczeniu. */
  private puffsOf(visible: VisibleTile, { border }: Door, time: number): Puff[] {
    const { eye, rays } = this
    const mx = (border.ax + border.bx) / 2
    const my = (border.ay + border.by) / 2
    if (rays.depthOf(mx, my) < 0.1) return []
    const out: Puff[] = []
    const count = 7 + Math.round(this.dread * 6)
    for (let i = 0; i < count; i++) {
      const cycle = time * (0.1 + hash2(i, border.seed) * 0.08) + hash2(i, border.seed + 1)
      const life = fract(cycle)
      const turn = Math.floor(cycle)
      const drift = (hash2(turn * 17 + i, border.seed + 2) - 0.5) * 2
      const ahead = 0.02 + life * (0.18 + hash2(turn + i * 5, border.seed + 3) * 0.2)
      const side = drift * (0.1 + life * 0.16) + Math.sin(time * 0.8 + i) * 0.02
      const x = mx + border.nx * ahead - border.ny * side
      const y = my + border.ny * ahead + border.nx * side
      const h = 0.03 + hash2(turn * 7 + i, border.seed + 4) * 0.3 * (0.4 + life * 0.8)
      const z = rays.depthOf(x, y)
      if (z < 0.16) continue
      out.push({
        x: eye.center + (eye.focal * rays.sideOf(x, y)) / z,
        y: eye.horizon + (eye.focal * (eye.h - h)) / z,
        radius: ((0.04 + life * 0.085) * eye.focal) / z,
        z,
        thick: Math.sin(Math.min(1, life * 1.15) * Math.PI) * (0.6 + this.dread * 0.2) * visible.reveal,
        shift: (i * 37 + turn * 11 + time * 3) % 128,
      })
    }
    return out
  }

  // ---------- Zwidy ----------

  private addVisions(add: Add, tiles: readonly VisibleTile[], time: number): void {
    const { dread, view, eye, rays } = this
    if (dread < DREAD.eyes) return

    // Oczy w mroku przejść i w szczelinach murów.
    tiles.forEach((visible) => {
      for (const { border } of visible.veils) {
        for (let i = 0; i < 1 + dread * 3; i++) {
          const vision = visionNow(time, 3.4, border.seed + i * 57, (dread - DREAD.eyes) * 1.2 + 0.18, 2.1)
          if (!vision) continue
          const t = 0.15 + hash2(vision.seed, 1) * 0.7
          add(
            visible,
            mix(border.ax, border.bx, t) + border.nx * 0.03,
            mix(border.ay, border.by, t) + border.ny * 0.03,
            0.1 + hash2(vision.seed, 2) * 0.24,
            0.006,
            (o) => drawLurkingEyes(view, o, vision),
            { glow: 1 },
          )
        }
      }
    })

    // Szukamy pomieszczenia przed graczem, w którym zjawa może stanąć.
    const ahead = tiles
      .filter(({ tile, reveal }) => reveal === 1 && rays.depthOf(tile.x, tile.y) > 0.25)
      .sort((a, b) => rays.depthOf(a.tile.x, a.tile.y) - rays.depthOf(b.tile.x, b.tile.y))
    const room = ahead[0]
    if (!room) return

    if (dread > DREAD.scurry) {
      const run = visionNow(time, 6.5, 301, dread * 0.8, 0.85)
      if (run) {
        const way = run.seed % 2 ? 1 : -1
        const side = mix(-0.42, 0.42, run.t) * way
        const deep = 0.12 + hash2(run.seed, 7) * 0.2
        add(
          room,
          room.tile.x + eye.fx * deep - eye.fy * side,
          room.tile.y + eye.fy * deep + eye.fx * side,
          Math.abs(Math.sin(run.t * 19)) * 0.02,
          0.17 / RAT_WIDTH,
          (o) => drawRat(view, { ...o, light: 0.42, solid: run.presence }, { jaw: 0.6, time: time * 3 }),
          { glow: 0.4 },
        )
      }
    }
    if (dread > DREAD.watcher) {
      const figure = visionNow(time, 5.2, 302, (dread - 0.35) * 1.3, 2)
      if (figure) {
        const host = ahead[Math.min(ahead.length - 1, figure.seed % 2)]
        const spread = host.tile.kind === 'chamber' ? 0.34 : 0.1
        const side = (hash2(figure.seed, 8) - 0.5) * 2 * spread
        const near = dread >= 1 ? figure.t * 0.22 : 0
        add(
          host,
          host.tile.x + eye.fx * (0.3 - near) - eye.fy * side,
          host.tile.y + eye.fy * (0.3 - near) + eye.fx * side,
          0,
          0.42 / WATCHER_HEIGHT,
          (o) => drawWatcher(view, o, figure, time),
          { glow: 1 },
        )
      }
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

  // ---------- Pierwszy plan ----------

  private drawFront(state: GameState, elapsed: number, dt: number, time: number, flame: number): void {
    const { phase } = state
    const { front } = this
    const scale = front.height / HAND_UNITS
    const gale = galeOf(state, elapsed)
    if (gale > 0) drawGale(front, time, gale, scale)
    if (!currentPlayer(state).downed && phase.name !== 'title') this.drawHands(state, elapsed, dt, time, flame, scale)
    if (phase.name === 'ratHit' && phase.face > 0) {
      drawClaws(front, elapsed, phase.face, scale)
      drawBurst(front, front.width / 2, front.height * 0.45, elapsed / 760, 47, {
        count: 40 * phase.face,
        reach: front.height * 0.6,
        fall: front.height * 0.5,
        colors: BLOOD,
        size: scale * 2,
      })
    }
  }

  private drawHands(state: GameState, elapsed: number, dt: number, time: number, flame: number, scale: number): void {
    const { phase } = state
    const { width, height } = this.front
    const { camera, front } = this
    const look = PLAYER_LOOKS[state.current]
    // Dłonie widać tak dobrze, jak pali się świeca; pochodnie w pokoju też pomagają.
    const light = Math.max(Math.min(1, 0.3 + 0.7 * flame), currentTile(state).lit ? 0.75 : 0.3)

    // Płaszcz wjeżdża od dołu, gdy gracz zerka na kieszeń.
    const bow = phase.name === 'pickup' ? smooth((camera.tilt - 0.24) / 0.1) : 0
    const coat: BrushOptions = { x: width * 0.5 - 4 * scale, y: height + (1 - bow) * 52 * scale, scale, seed: 31, light }
    if (bow > 0) drawCoat(front, coat, look)
    if (phase.name === 'pickup') this.drawPickingHand(state, elapsed, coat, scale, light)
    if (bow > 0) drawPocket(front, coat, look)
    if (phase.name === 'unlock' || (phase.name === 'chestOpen' && elapsed < 420)) this.drawKeyHand(state, elapsed, scale, light)
    this.moveBlade(state, elapsed, dt, time, scale, light)

    let drop = Math.sin(time * 1.7) * 0.6 + Math.abs(camera.stride) * 2.4 + bow * 14
    drop += Math.sin(time * 23) * Math.max(0, this.dread - 0.5) * 1.3
    let side = camera.stride * 0.6 + bow * 13
    if (phase.name === 'turnIntro') drop += (1 - smooth((elapsed - 500) / 700)) * 50
    if (phase.name === 'retreat') drop += 12
    if (phase.name === 'playerStrike') side += smooth(elapsed / DURATION.playerStrike) * 9
    if (phase.name === 'playerHit') side += (1 - smooth(elapsed / 420)) * 9
    if (phase.name === 'ratHit' && phase.face > 0) {
      // Cios szarpie ręką ze świecą.
      const jolt = Math.exp(-elapsed / 190)
      drop += jolt * 16 + Math.sin(elapsed * 0.05) * jolt * 4
      side += jolt * 12
    }
    const gale = galeOf(state, elapsed)
    if (gale > 0) {
      side += (Math.sin(time * 17) * 1.2 + 4) * gale
      drop += Math.sin(time * 13) * 1.4 * gale
    }
    const spot = this.candleSpot()
    if (phase.name === 'relight') {
      // Ręka schodzi nad krąg i wraca z płonącą świecą.
      const reach = smooth(elapsed / RELIGHT.reach) * (1 - smooth((elapsed - RELIGHT.lit - 260) / 520))
      side -= reach * ((spot.x - width * 0.56) / scale)
      drop += reach * 9
    }
    const x = Math.round(spot.x + side * scale)
    const y = Math.round(spot.y + drop * scale)
    const bend = gale > 0 ? Math.min(1, gale * 1.1 + Math.sin(time * 21) * 0.15) : Math.max(-0.5, Math.min(0.5, -camera.stride * 0.25))
    drawCandleHand(front, { x, y, scale, seed: 23 }, look, time, { flame, bend, light }, this.candleStamp)

    const wick = { x: x + 0.4 * scale, y: y - 41.5 * scale }
    if (flame < 0.05) {
      const fresh = phase.name === 'gust' ? 1 - 0.65 * clamp01((elapsed - GUST.dies - 500) / 900) : 0.35
      drawWick(front, wick.x, wick.y, scale, time, fresh, gale)
    } else {
      // Iskry wokół płomienia.
      for (let i = 0; i < 5; i++) {
        const cycle = time * (0.5 + hash2(i, 95) * 0.5) + hash2(i, 96)
        const age = fract(cycle)
        const turn = hash2(Math.floor(cycle) * 5 + i, 97) - 0.5
        drawEmber(front, wick.x + (turn * 14 + Math.sin(age * 8 + i) * 1.5 + bend * age * 26) * scale, wick.y - (3 + age * 17) * scale, scale * 0.75, age)
      }
    }
    if (phase.name === 'relight' && elapsed > RELIGHT.lit) {
      drawBurst(front, wick.x, wick.y - 3 * scale, (elapsed - RELIGHT.lit) / 620, 99, {
        count: 60,
        reach: 34 * scale,
        fall: -10 * scale,
        colors: [C.yellow, C.orange, C.white, C.red],
        size: scale * 1.3,
      })
    }
  }

  /** Sztylet w lewej ręce: widać go od ataku szczura do jego śmierci. */
  private moveBlade(state: GameState, elapsed: number, dt: number, time: number, scale: number, light: number): void {
    const { phase } = state
    const { front } = this
    const fighting = isCombat(phase)
    if (!fighting && !this.blade) return
    const { width, height } = front
    const reach = Math.min(width * 0.27, height * 0.56) / scale + 6
    const target = fighting ? bladeTarget(phase, elapsed, time, reach) : { x: -reach - 10, y: -80, turn: 0.2, quick: false }
    this.blade ??= { x: -reach, y: -70, turn: 0 }
    const { blade } = this
    const rate = target.quick ? 1 : 1 - Math.exp(-dt * 11)
    blade.x += (target.x - blade.x) * rate
    blade.y += (target.y - blade.y) * rate
    blade.turn += (target.turn - blade.turn) * rate
    if (!fighting && blade.y < -66) this.blade = null
    else drawBlade(front, PLAYER_LOOKS[state.current], blade, phase, elapsed, scale, light)
  }

  /** Miejsce na ekranie, w którym widać punkt podłogi albo coś nad nią. */
  private screenOf(x: number, y: number, h: number): { x: number; y: number; scale: number } {
    const { eye, rays } = this
    const z = Math.max(0.1, rays.depthOf(x, y))
    return {
      x: eye.center + (eye.focal * rays.sideOf(x, y)) / z,
      y: eye.horizon + (eye.focal * (eye.h - h)) / z,
      scale: eye.focal / z,
    }
  }

  /** Lewa ręka sięga po przedmiot, unosi go i wsuwa do kieszeni płaszcza. */
  private drawPickingHand(state: GameState, elapsed: number, coat: BrushOptions, scale: number, light: number): void {
    const { front } = this
    const { width, height } = front
    const { cell } = currentPlayer(state)
    const floor = this.screenOf(cell.x, cell.y, 0.02)
    const away = { x: width * 0.16, y: height * 1.35 }
    const shown = { x: width * 0.45, y: height * 0.56 }
    const pocket = { x: coat.x + POCKET.x * scale, y: coat.y - POCKET.y * scale }
    const above = { x: pocket.x - 6 * scale, y: pocket.y - 16 * scale }
    const inside = { x: pocket.x + 3 * scale, y: pocket.y + 9 * scale }
    const move = (from: { x: number; y: number }, to: { x: number; y: number }, t: number) => {
      const s = smooth(t)
      return { x: mix(from.x, to.x, s), y: mix(from.y, to.y, s) }
    }
    const { grab, lifted, pocket: arrive, stowed } = PICKUP
    let at
    if (elapsed < grab) at = move(away, floor, elapsed / (grab - 130))
    else if (elapsed < lifted) at = move(floor, shown, (elapsed - grab) / (lifted - grab - 120))
    else if (elapsed < arrive) at = move(shown, above, (elapsed - lifted - 90) / (arrive - lifted - 90))
    else if (elapsed < stowed) at = move(above, inside, (elapsed - arrive) / (stowed - arrive))
    else at = move(inside, away, (elapsed - stowed) / 330)

    const holding = elapsed > grab - 90 && elapsed < stowed
    const grip = elapsed < grab ? smooth((elapsed - grab + 130) / 130) : elapsed < stowed ? 1 : 1 - smooth((elapsed - stowed) / 150)
    const grown = mix((floor.scale * 0.13) / KEY_WIDTH, 1.35 * scale, smooth((elapsed - grab) / 380))
    const swing = elapsed > lifted ? mix(-0.35, -1.45, smooth((elapsed - lifted) / 500)) : mix(0, -0.35, smooth((elapsed - grab) / 300))
    drawFreeHand(front, { ...at, scale, seed: 29, light }, PLAYER_LOOKS[state.current], grip, () => {
      if (holding) drawKey(front, { x: at.x + 5 * grown, y: at.y + 3 * grown, scale: grown, seed: 11, light: Math.max(light, 0.6) }, swing)
    })
    const shine = (elapsed - lifted + 160) / 260
    if (shine > 0 && shine < 1) drawSparkle(front, at.x - 2 * grown, at.y - 5 * grown, scale * 2.4 * Math.sin(shine * Math.PI))
  }

  /** Lewa ręka wkłada klucz do zamka i przekręca go. */
  private drawKeyHand(state: GameState, elapsed: number, scale: number, light: number): void {
    const { front } = this
    const { width, height } = front
    const { cell } = currentPlayer(state)
    const chest = this.screenOf(cell.x, cell.y, 0)
    const unit = (chest.scale * 0.25) / CHEST_WIDTH
    const lock = { x: chest.x - 3 * scale, y: chest.y - 11 * unit }
    const away = { x: width * 0.16, y: height * 1.35 }
    const leaving = state.phase.name === 'chestOpen'
    const s = leaving ? 1 - smooth(elapsed / 400) : smooth(elapsed / UNLOCK_REACH)
    const turn = leaving ? 1 : smooth((elapsed - UNLOCK_REACH - 60) / 330)
    const at = { x: mix(away.x, lock.x, s), y: mix(away.y, lock.y, s) }
    drawFreeHand(front, { ...at, scale, seed: 29, light }, PLAYER_LOOKS[state.current], 1, () => {
      if (!leaving) drawKey(front, { x: at.x + 5 * scale, y: at.y + 4 * scale, scale: scale * 1.05, seed: 11, light: Math.max(light, 0.6) }, 0.25 - turn * 1.5)
    })
  }
}

/** Jak mocno pali się świeca aktywnego gracza: 0 – zgaszona, 1 – normalnie. */
function flameLevel(state: GameState, elapsed: number, time: number): number {
  const { phase } = state
  if (phase.name === 'gust') {
    if (elapsed >= GUST.dies + 130) return 0
    const pressed = smooth((elapsed - GUST.bends) / (GUST.dies - GUST.bends))
    const flutter = 1 - pressed * (0.45 + wave(time * 17, 12) * 0.3)
    return flutter * (1 - clamp01((elapsed - GUST.dies) / 130))
  }
  if (phase.name === 'relight') {
    const t = (elapsed - RELIGHT.lit) / 260
    // Knot chwyta ogień z krótkim rozbłyskiem.
    return t <= 0 ? 0 : t < 1 ? smooth(t) * 1.35 : 1 + 0.35 * (1 - smooth((t - 1) / 2))
  }
  return currentPlayer(state).candle ? 1 : 0
}

/** Siła wiatru na ekranie: pełna przy podmuchu, a w wietrznej komnacie lekki przeciąg. */
function galeOf(state: GameState, elapsed: number): number {
  const { phase } = state
  if (phase.name === 'gust') return smooth(elapsed / 420) * (1 - 0.85 * smooth((elapsed - 1500) / 850))
  return currentTile(state).windy && phase.name !== 'walk' ? 0.15 : 0
}

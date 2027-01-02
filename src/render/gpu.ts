import { SHADOW_BINS, type ShadowMap } from './lights.ts'
import { bakeFloor, bakeSmoke, bakeWall, MAT, MAT_LEVELS, SMOKE_SIDE, type Texture } from './masonry.ts'
import type { Panel } from './geometry.ts'
import { tones } from './palette.ts'
import type { Eye, Face, VisibleTile } from './raycast.ts'
import { COVER_VERTEX, DATA, MAX_HALOS, PRESENT_FRAGMENT, PUFF_FRAGMENT, PUFF_VERTEX, RAMP_STEPS, WORLD_FRAGMENT } from './shaders.ts'
import { hash2, type PixelBuffer } from './spray.ts'
import { largestView, type View } from './view.ts'

/** Poświata wokół płomienia, w pikselach widoku. Ujemna moc to zimny blask teleportu. */
export interface Halo {
  x: number
  y: number
  radius: number
  power: number
}

/** Kłąb aury, w pikselach widoku. */
export interface Puff {
  x: number
  y: number
  radius: number
  z: number
  /** Gęstość (0–1) i przesunięcie wzoru dymu. */
  thick: number
  shift: number
}

/** Nastrój obrazu; wszystkie liczby od 0 w górę. */
export interface Mood {
  time: number
  dread: number
  /** Blask czerwonego kręgu, gdy świeca zgasła. */
  circle: number
  /** Jak dobrze oczy widzą bez światła. */
  night: number
  roll: number
  waves: number
  /** O ile strach zawęża pole widzenia (0–1). */
  tunnel: number
  red: number
  violet: number
  /** 0 – czerń, 1 – cały obraz. */
  shown: number
  gale: number
  /** Mrok wlewający się od brzegu ekranu: kierunek (w prawo, w dół) i siła 0–1. */
  lurk: readonly [number, number, number]
  /** Wir teleportu zakrywający ekran (0–1). */
  warp: number
  /** Przejście między płytkami: do 1 ekran ciemnieje, od 1 do 2 się rozjaśnia. */
  passage: number
  /** Rozmyty wzrok: siła 0–1 pomnożona przez wysokość obrazu. */
  blur: number
  /** Powieki: 1 – otwarte, poniżej 0 – zamknięte. */
  lids: number
  /** 0–1: ile podłogi zalała rzeka krwi i jak czarna jest mgła. */
  flood: number
  /** 0–1: maska spawacza opuszczona na oczy. */
  visor: number
}

// Odcienie od ciemności do pełnego światła. Każdy materiał ma dwie odmiany,
// chłodniejszą i cieplejszą, które przechodzą w siebie wielkimi plamami.
const RAMPS: Record<keyof typeof MAT, readonly [string, string]> = {
  stone: [
    '#000000 #100f18 #23222e #393a3f #565552 #737270 #918c8e #aeb9c0 #d5e2ee',
    '#000000 #120f16 #291f2a #43363a #5f5550 #80705f #a08b70 #c4ab84 #ead3a6',
  ],
  sandstone: [
    '#000000 #150f17 #2e1c27 #4a2c2c #673e34 #875a41 #a6764f #c99a66 #ecc891',
    '#000000 #170f14 #351e22 #573229 #784a32 #9a6a41 #bd8a54 #ddb173 #f7dba6',
  ],
  mortar: [
    '#000000 #08070b #14121a #221f27 #322c2d #473c36 #5f5044 #7b6854 #9c8768',
    '#000000 #0a070a #1a1118 #2c1c20 #402a26 #583b2e #72503a #8f694a #b38a62',
  ],
  hole: [
    '#000000 #030305 #08070b #100d13 #1a151b #271e22 #382a29 #4d3a32 #66503f',
    '#000000 #030305 #08070b #100d13 #1a151b #271e22 #382a29 #4d3a32 #66503f',
  ],
  moss: [
    '#000000 #0b1210 #17241a #253a20 #365226 #4b6f2c #649033 #83b53f #b0dd5c',
    '#000000 #0e1512 #1c2a1d #31421f #475c28 #617b2f #80a03a #a5c64c #d3ec7c',
  ],
  earth: [
    '#000000 #140d12 #2c1b20 #472c27 #633f30 #82573c #a2744c #c3965f #e6c084',
    '#000000 #120d11 #261a20 #3d2a28 #563c31 #714f3b #8f6949 #ae875a #d2ab76',
  ],
  slab: [
    '#000000 #120f16 #28222c #40383c #5a5150 #776a62 #968573 #b8a386 #dcc8a2',
    '#000000 #150f14 #30201f #4c342c #69493a #886048 #a77e5b #c79f72 #ebc797',
  ],
  water: [
    '#000000 #04060d #0a0f1d #131c33 #20304e #35507a #5b7fa8 #9cc0dc #eaf6ff',
    '#000000 #05060b #0c0f19 #181b2b #2a2f42 #454c60 #6f7a88 #aab4b4 #f2f0e0',
  ],
  aura: [
    '#000000 #050308 #0d0815 #190f26 #28163a #3b1f54 #532b70 #713b91 #9650b4',
    '#000000 #050308 #0d0815 #190f26 #28163a #3b1f54 #532b70 #713b91 #9650b4',
  ],
  gore: [
    '#000000 #12050a #280a12 #43101a #641620 #8a1e26 #b02a2c #d0483f #ee7a66',
    '#000000 #12050a #280a12 #43101a #641620 #8a1e26 #b02a2c #d0483f #ee7a66',
  ],
  paint: [
    '#000000 #1a060a #3c0c12 #64131a #8e1d20 #b62a28 #d83e32 #f0603f #ff9560',
    '#000000 #180609 #360b11 #5a1118 #801a1d #a62624 #c8382d #e2563a #f88a5a',
  ],
  rift: [
    '#000000 #03100f #06211f #0a3a36 #0f5c52 #188a76 #34bd98 #86ecc0 #e8fff0',
    '#000000 #03100f #06211f #0a3a36 #0f5c52 #188a76 #34bd98 #86ecc0 #e8fff0',
  ],
  straw: [
    '#000000 #151009 #2e2214 #4d3a1e #70562a #94743a #b8944c #d9b566 #f6dc94',
    '#000000 #171008 #332411 #553d1b #7c5a26 #a27a34 #c69c46 #e6bf62 #fce692',
  ],
  lime: [
    '#000000 #121117 #2a2830 #47444c #69656a #8e8a8a #b3afa9 #d6d2c8 #f6f3e8',
    '#000000 #131215 #2c2a2a #4a4742 #6d695f #938e80 #b8b2a0 #dad4c0 #f8f2de',
  ],
}

type Uniforms = Record<string, WebGLUniformLocation | null>

interface Program {
  handle: WebGLProgram
  at: Uniforms
}

const MAX_PUFFS = 512
const SHADOW_ROWS = 256

/** Czy przeglądarka potrafi rysować grę. Sprawdzamy na próbnym płótnie. */
export function canDraw(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2')
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return gl !== null
}

/** Ziarno wzoru, a od 128 w górę – zasłona, za którą jest znana droga. */
const seedOf = ({ seed, known }: Panel): number => (seed & 127) + (known ? 128 : 0)

/** Cała rozmowa z kartą graficzną: tekstury, opis sceny i kolejne przebiegi rysowania. */
export class Gpu {
  private readonly gl: WebGL2RenderingContext
  private readonly world: Program
  private readonly puffs: Program
  private readonly present: Program
  private readonly data = new Float32Array(DATA.width * DATA.height * 4)
  private readonly puffData = new Float32Array(MAX_PUFFS * 6)
  private readonly puffBuffer: WebGLBuffer
  private readonly puffArray: WebGLVertexArrayObject
  private readonly emptyArray: WebGLVertexArrayObject
  private readonly target: WebGLFramebuffer
  /** Tekstury na stałych miejscach; numer miejsca to numer w tej tablicy. */
  private readonly textures: WebGLTexture[]
  private shadowRows = new Map<ShadowMap, number>()
  private width = 0
  private height = 0

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'high-performance' })
    if (!gl) throw new Error('Ta przeglądarka nie obsługuje WebGL2.')
    this.gl = gl
    this.world = this.build(COVER_VERTEX, WORLD_FRAGMENT)
    this.puffs = this.build(PUFF_VERTEX, PUFF_FRAGMENT)
    this.present = this.build(COVER_VERTEX, PRESENT_FRAGMENT)
    this.textures = Object.keys(UNIT).map(() => gl.createTexture())
    this.target = gl.createFramebuffer()

    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    this.bakeStone(UNIT.wallRelief, UNIT.wallMats, bakeWall(), false)
    this.bakeStone(UNIT.floorRelief, UNIT.floorMats, bakeFloor(), true)
    this.bind(UNIT.smoke, gl.LINEAR, gl.LINEAR, gl.REPEAT)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, SMOKE_SIDE, SMOKE_SIDE, 0, gl.RED, gl.UNSIGNED_BYTE, bakeSmoke())
    this.bind(UNIT.ramps)
    const kinds = Object.keys(MAT) as (keyof typeof MAT)[]
    const ramps = new Uint32Array(kinds.flatMap((kind) => RAMPS[kind].flatMap((keys) => [...tones(RAMP_STEPS, ...keys.split(' '))])))
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, RAMP_STEPS, kinds.length * 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(ramps.buffer))
    this.bind(UNIT.data)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, DATA.width, DATA.height)
    this.bind(UNIT.shadows)
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, SHADOW_BINS, SHADOW_ROWS)

    this.emptyArray = gl.createVertexArray()
    this.puffArray = gl.createVertexArray()
    this.puffBuffer = gl.createBuffer()
    gl.bindVertexArray(this.puffArray)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.puffBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, this.puffData.byteLength, gl.DYNAMIC_DRAW)
    for (const [slot, size, offset] of [[0, 4, 0], [1, 2, 16]]) {
      gl.enableVertexAttribArray(slot)
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 24, offset)
      gl.vertexAttribDivisor(slot, 1)
    }
  }

  resize(width: number, height: number): void {
    const { gl } = this
    this.width = width
    this.height = height
    const side = largestView(width, height)
    const allocate = (unit: number, format: number, w: number, h: number, from: number, type: number) => {
      this.bind(unit)
      gl.texImage2D(gl.TEXTURE_2D, 0, format, w, h, 0, from, type, null)
    }
    allocate(UNIT.surface, gl.RG32F, side, side, gl.RG, gl.FLOAT)
    allocate(UNIT.objects, gl.RGBA8, side, side, gl.RGBA, gl.UNSIGNED_BYTE)
    allocate(UNIT.world, gl.RGBA8, side, side, gl.RGBA, gl.UNSIGNED_BYTE)
    allocate(UNIT.front, gl.RGBA8, width, height, gl.RGBA, gl.UNSIGNED_BYTE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.textures[UNIT.world], 0)
  }

  /** Rysuje mury, podłogę, światło i aurę. Musi mieć gotowe powierzchnie w `view`. */
  drawWorld(view: View, eye: Eye, tiles: readonly VisibleTile[], faces: readonly Face[], halos: readonly Halo[], puffs: readonly Puff[], mood: Mood): void {
    const { gl, world } = this
    gl.activeTexture(gl.TEXTURE0 + UNIT.surface)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, view.height, view.width, gl.RG, gl.FLOAT, view.surfaces)
    const grid = this.describe(eye, tiles, faces)

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target)
    gl.viewport(0, 0, view.width, view.height)
    gl.disable(gl.BLEND)
    gl.useProgram(world.handle)
    gl.uniform4f(world.at.uEye, eye.x, eye.y, eye.h, eye.focal)
    gl.uniform4f(world.at.uLook, eye.fx, eye.fy, eye.center, eye.horizon)
    gl.uniform2f(world.at.uCorner, view.minX, view.minY)
    gl.uniform2f(world.at.uGrid, grid.x, grid.y)
    // Czas zawijamy, żeby po godzinach gry ruch dymu nadal był płynny.
    gl.uniform4f(world.at.uMood, mood.time % 1024, mood.dread, mood.circle, mood.night)
    gl.uniform1f(world.at.uFlood, mood.flood)
    const shown = halos.slice(0, MAX_HALOS)
    gl.uniform1i(world.at.uHaloCount, shown.length)
    if (shown.length > 0) gl.uniform4fv(world.at.uHalos, shown.flatMap(({ x, y, radius, power }) => [x, y, radius, power]))
    gl.bindVertexArray(this.emptyArray)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.drawPuffs(view, puffs, mood.flood)
  }

  private drawPuffs(view: View, puffs: readonly Puff[], black: number): void {
    const count = Math.min(puffs.length, MAX_PUFFS)
    if (count === 0) return
    const { gl, puffData } = this
    for (let i = 0; i < count; i++) {
      const { x, y, radius, z, thick, shift } = puffs[i]
      puffData.set([x, y, radius, z, thick, shift], i * 6)
    }
    gl.useProgram(this.puffs.handle)
    gl.uniform2f(this.puffs.at.uCorner, view.minX, view.minY)
    gl.uniform2f(this.puffs.at.uSize, view.width, view.height)
    gl.uniform1f(this.puffs.at.uBlack, black)
    gl.bindVertexArray(this.puffArray)
    gl.bindBuffer(gl.ARRAY_BUFFER, this.puffBuffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, puffData, 0, count * 6)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count)
    gl.disable(gl.BLEND)
  }

  /** Składa na ekranie mury, obiekty z `view` i pierwszy plan. */
  finish(view: View, front: PixelBuffer, mood: Mood): void {
    const { gl, present, width, height } = this
    const bytes = (pixels: Uint32Array, size: number) => new Uint8Array(pixels.buffer, 0, size * 4)
    gl.activeTexture(gl.TEXTURE0 + UNIT.objects)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, view.width, view.height, gl.RGBA, gl.UNSIGNED_BYTE, bytes(view.objects, view.width * view.height))
    gl.activeTexture(gl.TEXTURE0 + UNIT.front)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes(front.pixels, width * height))

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.useProgram(present.handle)
    gl.uniform4f(present.at.uFrame, width, height, view.minX, view.minY)
    gl.uniform2f(present.at.uSize, view.width, view.height)
    gl.uniform4f(present.at.uTurn, Math.cos(mood.roll), Math.sin(mood.roll), mood.waves, mood.time % 1024)
    gl.uniform4f(present.at.uFog, mood.tunnel, mood.red, mood.violet, mood.shown)
    gl.uniform1f(present.at.uGale, mood.gale)
    gl.uniform3f(present.at.uLurk, ...mood.lurk)
    gl.uniform1f(present.at.uWarp, mood.warp)
    gl.uniform1f(present.at.uPass, mood.passage)
    gl.uniform1f(present.at.uVisor, mood.visor)
    gl.uniform2f(present.at.uDaze, mood.blur, mood.lids)
    gl.bindVertexArray(this.emptyArray)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  // ---------- Opis sceny ----------

  /** Zapisuje płytki, światła i płaszczyzny do tablicy; zwraca pierwsze pole siatki. */
  private describe(eye: Eye, tiles: readonly VisibleTile[], faces: readonly Face[]): { x: number; y: number } {
    const { gl, data } = this
    const { width, gridSide } = DATA
    const put = (row: number, column: number, a: number, b = 0, c = 0, d = 0) => {
      const i = (row * width + column) * 4
      data[i] = a
      data[i + 1] = b
      data[i + 2] = c
      data[i + 3] = d
    }
    const grid = { x: Math.round(eye.x) - (gridSide >> 1), y: Math.round(eye.y) - (gridSide >> 1) }
    for (let slot = 0; slot < gridSide * gridSide; slot++) put(0, slot, -1)

    tiles.slice(0, DATA.maxTiles).forEach(({ tile, lights, ambient, reveal, veils, shades, awake }, index) => {
      const row = DATA.tileRow + index
      const gx = tile.x - grid.x
      const gy = tile.y - grid.y
      if (gx >= 0 && gy >= 0 && gx < gridSide && gy < gridSide) put(0, gy * gridSide + gx, index)
      const count = Math.min(lights.length, DATA.maxLights)
      put(row, 0, tile.x, tile.y, tile.kind === 'chamber' ? 1 : 0, reveal)
      put(row, 1, ambient, count, veils.length, shades.length)
      const openings = tile.exits.reduce((bits, open, dir) => (open || tile.portal === dir ? bits | (1 << dir) : bits), 0)
      put(row, 2, tile.x === 0 && tile.y === 0 ? 1 : 0, openings, awake ? 1 : 0)
      for (let i = 0; i < count; i++) {
        const { x, y, h, power, core, reach, shadows, warmth } = lights[i]
        put(row, DATA.lights + i * 2, x, y, h, power)
        put(row, DATA.lights + i * 2 + 1, core, reach, shadows ? this.shadowRow(shadows) : -1, warmth)
      }
      veils.forEach(({ border }, i) => {
        put(row, DATA.veils + i * 2, (border.ax + border.bx) / 2, (border.ay + border.by) / 2, border.nx, border.ny)
        put(row, DATA.veils + i * 2 + 1, seedOf(border))
      })
      shades.forEach(({ x, y, r }, i) => put(row, DATA.shades + i, x, y, r))
    })

    const most = (DATA.height - DATA.faceRow) * DATA.facesPerRow
    const count = Math.min(faces.length, most)
    for (let i = 0; i < count; i++) {
      const { panel, kind, tile } = faces[i]
      const row = DATA.faceRow + Math.floor(i / DATA.facesPerRow)
      const column = (i % DATA.facesPerRow) * 3
      put(row, column, panel.ax, panel.ay, panel.bx, panel.by)
      put(row, column + 1, panel.nx, panel.ny, kind, tile)
      // Początek wzoru zależy od płaszczyzny, a nie od kawałka muru, który na niej leży.
      const plane = Math.round((panel.ax * panel.nx + panel.ay * panel.ny) * 1000)
      put(row, column + 2, hash2(plane, panel.nx + panel.ny * 3) * 8, seedOf(panel))
    }
    gl.activeTexture(gl.TEXTURE0 + UNIT.data)
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, DATA.faceRow + Math.ceil(count / DATA.facesPerRow), gl.RGBA, gl.FLOAT, data)
    return grid
  }

  /** Wiersz tekstury z cieniami tego płomienia; nowe cienie wysyła do karty. */
  private shadowRow(map: ShadowMap): number {
    let row = this.shadowRows.get(map)
    if (row === undefined) {
      const { gl } = this
      row = this.shadowRows.size
      if (row === SHADOW_ROWS) {
        // Miejsce się skończyło: najstarszy wiersz oddajemy nowym cieniom.
        const [oldest, freed] = this.shadowRows.entries().next().value!
        this.shadowRows.delete(oldest)
        row = freed
      }
      this.shadowRows.set(map, row)
      gl.activeTexture(gl.TEXTURE0 + UNIT.shadows)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, row, SHADOW_BINS, 1, gl.RED, gl.FLOAT, map)
    }
    return row
  }

  // ---------- Przygotowanie ----------

  /** Wybiera teksturę na jej stałym miejscu i ustawia, jak jest próbkowana. */
  private bind(unit: number, min: number = this.gl.NEAREST, mag: number = this.gl.NEAREST, wrap: number = this.gl.CLAMP_TO_EDGE): void {
    const { gl } = this
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, this.textures[unit])
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, min)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, mag)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap)
  }

  private bakeStone(relief: number, mats: number, { width, height, relief: pixels, mats: levels }: Texture, slanted: boolean): void {
    const { gl } = this
    this.bind(relief, gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR, gl.REPEAT)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    gl.generateMipmap(gl.TEXTURE_2D)
    // Podłogę oglądamy z ukosa: takie próbkowanie zachowuje jej ostrość w oddali.
    const slant = slanted && gl.getExtension('EXT_texture_filter_anisotropic')
    if (slant) gl.texParameterf(gl.TEXTURE_2D, slant.TEXTURE_MAX_ANISOTROPY_EXT, 8)
    this.bind(mats, gl.NEAREST_MIPMAP_NEAREST, gl.NEAREST, gl.REPEAT)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, MAT_LEVELS - 1)
    levels.forEach((level, i) => gl.texImage2D(gl.TEXTURE_2D, i, gl.R8, width >> i, height >> i, 0, gl.RED, gl.UNSIGNED_BYTE, level))
  }

  private build(vertex: string, fragment: string): Program {
    const { gl } = this
    const handle = gl.createProgram()
    const parts = [gl.VERTEX_SHADER, gl.FRAGMENT_SHADER].map((type, i) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, i === 0 ? vertex : fragment)
      gl.compileShader(shader)
      gl.attachShader(handle, shader)
      return shader
    })
    gl.linkProgram(handle)
    if (!gl.getProgramParameter(handle, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`Błąd programu karty graficznej: ${parts.map((part) => gl.getShaderInfoLog(part)).join(' ')} ${gl.getProgramInfoLog(handle)}`)
    }
    gl.useProgram(handle)
    const at: Uniforms = {}
    const count = gl.getProgramParameter(handle, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < count; i++) {
      const name = gl.getActiveUniform(handle, i)!.name.replace('[0]', '')
      at[name] = gl.getUniformLocation(handle, name)
      const unit = UNIT[(name[1].toLowerCase() + name.slice(2)) as keyof typeof UNIT] as number | undefined
      if (unit !== undefined) gl.uniform1i(at[name], unit)
    }
    return { handle, at }
  }
}

/** Stałe miejsca tekstur; nazwa miejsca to nazwa zmiennej w shaderze bez „u" na początku. */
const UNIT = {
  surface: 0,
  data: 1,
  shadows: 2,
  wallRelief: 3,
  wallMats: 4,
  floorRelief: 5,
  floorMats: 6,
  smoke: 7,
  ramps: 8,
  world: 9,
  objects: 10,
  front: 11,
} as const

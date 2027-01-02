import { hash2 } from './spray.ts'

// Tekstury lochu powstają raz, z samych liczb: kamienne bloki, fugi, pęknięcia,
// wybite cegły i mech. Zapisujemy też wysokość i nachylenie powierzchni, dzięki
// czemu każdy blok łapie światło od tej strony, z której naprawdę świeci płomień.

/** Tyle punktów tekstury przypada na bok jednej płytki lochu. */
export const TEXELS = 256

/** Rodzaj powierzchni; decyduje o zestawie kolorów. */
export const MAT = { stone: 0, sandstone: 1, mortar: 2, hole: 3, moss: 4, earth: 5, slab: 6, water: 7, aura: 8, gore: 9, paint: 10, rift: 11, straw: 12, lime: 13 } as const

/** Mapa bitowa: w `relief` są nachylenie w poziomie i w pionie, jasność własna i wysokość. */
export interface Texture {
  width: number
  height: number
  relief: Uint8Array
  /** Rodzaj powierzchni; każdy następny poziom ma dwa razy mniej punktów. */
  mats: readonly Uint8Array[]
}

export const MAT_LEVELS = 5

const ease = (t: number): number => t * t * (3 - 2 * t)
const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const wrap = (v: number, size: number): number => ((v % size) + size) % size

/** Gładki szum na siatce, która powtarza się co `columns` × `rows` oczek. */
class Field {
  private readonly columns: number
  private readonly rows: number
  private readonly values: Float32Array

  constructor(columns: number, rows: number, seed: number) {
    this.columns = columns
    this.rows = rows
    this.values = Float32Array.from({ length: columns * rows }, (_, i) => hash2(i, seed))
  }

  at(x: number, y: number): number {
    const { columns, rows, values } = this
    const ix = Math.floor(x)
    const iy = Math.floor(y)
    const fx = ease(x - ix)
    const fy = ease(y - iy)
    const x0 = ix % columns
    const x1 = (ix + 1) % columns
    const y0 = (iy % rows) * columns
    const y1 = ((iy + 1) % rows) * columns
    const top = values[y0 + x0] * (1 - fx) + values[y0 + x1] * fx
    const bottom = values[y1 + x0] * (1 - fx) + values[y1 + x1] * fx
    return top * (1 - fy) + bottom * fy
  }
}

interface Relief {
  width: number
  height: number
  /** Czy tekstura powtarza się także w pionie (podłoga). */
  loops: boolean
  bump: Float32Array
  shade: Float32Array
  mat: Uint8Array
}

function finish({ width, height, loops, bump, shade, mat }: Relief): Texture {
  const relief = new Uint8Array(width * height * 4)
  const row = (y: number) => (loops ? wrap(y, height) : Math.max(0, Math.min(height - 1, y))) * width
  const slope = (v: number) => Math.max(0, Math.min(255, Math.round(128 + v * 170)))
  for (let y = 0; y < height; y++) {
    const above = row(y + 1)
    const below = row(y - 1)
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      relief[i * 4] = slope(bump[y * width + wrap(x - 1, width)] - bump[y * width + wrap(x + 1, width)])
      relief[i * 4 + 1] = slope(bump[below + x] - bump[above + x])
      relief[i * 4 + 2] = clamp01(shade[i]) * 255
      relief[i * 4 + 3] = clamp01((bump[i] + 0.8) / 2.2) * 255
    }
  }
  const mats = [mat]
  for (let level = 1; level < MAT_LEVELS; level++) {
    const from = mats[level - 1]
    const wide = width >> (level - 1)
    const w = width >> level
    mats.push(
      Uint8Array.from({ length: w * (height >> level) }, (_, i) => {
        // Losowy z czterech punktów: z daleka plamy mieszają się jak spray.
        const pick = Math.floor(hash2(i, 77) * 4)
        return from[(Math.floor(i / w) * 2 + (pick >> 1)) * wide + (i % w) * 2 + (pick & 1)]
      }),
    )
  }
  return { width, height, relief, mats }
}

/** Ściana z nieregularnych bloków. Wiersz 0 to podłoga. */
export function bakeWall(): Texture {
  const width = 2048
  const height = 256
  const size = width * height
  const bump = new Float32Array(size)
  const shade = new Float32Array(size)
  const mat = new Uint8Array(size)
  const fine = new Field(1024, 128, 10)
  const rough = new Field(512, 64, 11)
  const wavy = new Field(256, 32, 14)
  const patch = new Field(128, 16, 12)
  const jag = new Field(256, 64, 13)

  for (let bottom = 0, course = 0; bottom < height; course++) {
    const tall = Math.min(height - bottom, 26 + Math.floor(hash2(course, 1) * 13))
    const start = Math.floor(hash2(course, 2) * 80)
    for (let left = 0, n = 0; left < width; n++) {
      let wide = 34 + Math.floor(hash2(course * 131 + n, 3) * 42)
      if (width - left - wide < 34) wide = width - left > 88 ? Math.floor((width - left) / 2) : width - left
      const id = course * 131 + n
      const tone = 0.5 + hash2(id, 4) * 0.5
      const fate = hash2(id, 5)
      // Co któryś blok jest z cieplejszego kamienia.
      const block = hash2(id, 6) < 0.42 ? MAT.sandstone : MAT.stone
      // Bloki osiadły: każdy jest odrobinę przechylony i inaczej wysunięty ze ściany.
      const leanU = (hash2(id, 7) - 0.5) * 0.9
      const leanV = (hash2(id, 8) - 0.5) * 0.7
      const push = hash2(id, 9) * 0.25
      // Część bloków wypadła ze ściany, a część jest ułamana od góry.
      const missing = course > 0 && fate < 0.045
      const broken = !missing && fate < 0.16
      for (let by = 0; by < tall; by++) {
        for (let bx = 0; bx < wide; bx++) {
          const x = (start + left + bx) % width
          const y = bottom + by
          const i = y * width + x
          const grit = fine.at(x / 2, y / 2)
          const grain = rough.at(x / 4, y / 4)
          const wave = wavy.at(x / 8, y / 8)
          const blot = patch.at(x / 16, y / 16)
          // Odległość od brzegu bloku o wyoblonych, wyszczerbionych rogach.
          const ex = Math.min(bx, wide - 1 - bx) - 1 + (wave - 0.5) * 3.4
          const ey = Math.min(by, tall - 1 - by) - 1 + (wave - 0.5) * 3.4
          const round = 5 + blot * 6
          const qx = Math.max(0, round - ex)
          const qy = Math.max(0, round - ey)
          const edge = qx > 0 && qy > 0 ? round - Math.sqrt(qx * qx + qy * qy) : Math.min(ex, ey)
          const cut = tall * (0.3 + jag.at(x / 10, course) * 0.65) + (grain - 0.5) * 4
          if (edge < 1.3) {
            mat[i] = MAT.mortar
            shade[i] = 0.2 + grain * 0.2 + grit * 0.14
            bump[i] = grain * 0.22 + grit * 0.14
          } else if (missing || (broken && by > cut)) {
            // Wnęka: u dołu widać oświetloną półkę, wyżej jest już tylko mrok.
            const ledge = missing ? by < 6 + grain * 5 : by < cut + 4
            mat[i] = ledge ? block : MAT.hole
            shade[i] = ledge ? 0.55 * tone : 0.1 + grain * 0.2 + clamp01(1 - edge / 9) * 0.2
            bump[i] = ledge ? 0.1 + grain * 0.2 : -0.75 + grain * 0.12
          } else {
            const bevel = ease(clamp01((edge - 1.3) / 6.5))
            // Dziobata powierzchnia: drobne wżery i odłupane brzegi.
            const pit = clamp01((grain * 0.6 + grit * 0.4 - 0.7) * 6) * (0.4 + blot * 0.9)
            const chip = edge < 9 && blot * wave > 0.4 ? clamp01((blot * wave - 0.4) * 9) : 0
            mat[i] = block
            shade[i] = tone * (0.72 + grain * 0.2 + grit * 0.12 + (blot - 0.5) * 0.36) * (1 - pit * 0.45) * (1 - chip * 0.22) * (0.8 + bevel * 0.2)
            bump[i] =
              0.18 + push + bevel * 0.62 + (bx / wide - 0.5) * leanU + (by / tall - 0.5) * leanV + (grain - 0.5) * 0.3 + (grit - 0.5) * 0.2 + (blot - 0.5) * 0.45 - pit * 0.42 - chip * 0.38
          }
        }
      }
      left += wide
    }
    bottom += tall
  }

  // Pęknięcia biegnące przez kilka bloków, z cienkimi odnogami.
  for (let crack = 0; crack < 46; crack++) {
    let x = hash2(crack, 21) * width
    let y = 50 + hash2(crack, 22) * 190
    const lean = (hash2(crack, 23) - 0.5) * 1.5
    const steps = 40 + hash2(crack, 24) * 90
    for (let s = 0; s < steps && y > 2; s++) {
      x += lean + (hash2(crack * 197 + s, 25) - 0.5) * 2.6
      y -= 0.4 + hash2(crack * 197 + s, 26) * 0.9
      const wide = s < steps * 0.6 && s % 5 !== 0 ? 2 : 1
      for (let w = 0; w < wide; w++) {
        const i = Math.floor(y) * width + wrap(Math.floor(x) + w, width)
        if (mat[i] === MAT.mortar || mat[i] === MAT.hole) continue
        shade[i] *= 0.28
        bump[i] -= 0.55
      }
    }
  }

  // Zacieki: woda ściągnęła ze sobą brud w dół muru.
  const drip = new Field(512, 4, 36)
  // Mech rośnie strefami: najchętniej tuż nad podłogą, w fugach i pod wnękami.
  const zones = new Field(16, 4, 31)
  const clumps = new Field(128, 16, 32)
  const leaves = new Field(410, 52, 33)
  const strands = new Field(342, 4, 34)
  const tufts = new Field(683, 64, 35)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x
      if (mat[i] === MAT.hole) continue
      shade[i] *= 0.78 + drip.at(x / 4, y / 80) * 0.34
      const zone = zones.at(x / 128, y / 160)
      const clump = clumps.at(x / 16, y / 16) * 0.55 + leaves.at(x / 5, y / 5) * 0.45
      const streak = strands.at(x / 6, y / 80)
      const low = (1 - clamp01(y / 68)) * 0.3
      const tuft = tufts.at(x / 3, y / 4)
      const leaf = fine.at(x / 2, y / 2)
      const amount = zone * 0.72 + clump * 0.66 + streak * 0.2 + low + (mat[i] === MAT.mortar ? 0.12 : 0) - (tuft < 0.32 ? 0.1 : 0)
      if (amount < 1.04) continue
      mat[i] = MAT.moss
      // Kępki: jasne czubki, a między nimi głęboki cień.
      const thick = clamp01((amount - 1.04) * 5)
      shade[i] = clamp01(0.5 + (clump - 0.5) * 1.1 + (tuft - 0.5) * 0.8 + (leaf - 0.5) * 0.7 + thick * 0.15)
      bump[i] = mix(bump[i], 0.75, 0.5) + thick * 0.25 + clump * 0.3 + tuft * 0.5 + leaf * 0.32
    }
  }
  return finish({ width, height, loops: false, bump, shade, mat })
}

/** Podłoga: popękane płyty zasypane ziemią, tu i ówdzie kałuża. */
export function bakeFloor(): Texture {
  const side = 512
  const cells = 9
  const span = side / cells
  const bump = new Float32Array(side * side)
  const shade = new Float32Array(side * side)
  const mat = new Uint8Array(side * side)
  const fine = new Field(256, 256, 47)
  const rough = new Field(128, 128, 43)
  const wavy = new Field(64, 64, 48)
  const patch = new Field(16, 16, 44)
  const wide = new Field(8, 8, 45)
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const i = y * side + x
      const wave = wavy.at(x / 8, y / 8)
      const sx = x + (wave - 0.5) * 7
      const sy = y + (wavy.at(y / 8, x / 8) - 0.5) * 7
      let nearest = 1e9
      let second = 1e9
      let owner = 0
      const cx = Math.floor(sx / span)
      const cy = Math.floor(sy / span)
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const id = wrap(cx + dx, cells) + wrap(cy + dy, cells) * cells
          const px = Math.abs((cx + dx + 0.2 + hash2(id, 41) * 0.6) * span - sx)
          const py = Math.abs((cy + dy + 0.2 + hash2(id, 42) * 0.6) * span - sy)
          const d = Math.max(px, py) * 0.6 + Math.sqrt(px * px + py * py) * 0.4
          if (d < nearest) {
            second = nearest
            nearest = d
            owner = id
          } else if (d < second) second = d
        }
      }
      const grit = fine.at(x / 2, y / 2)
      const grain = rough.at(x / 4, y / 4)
      const blot = patch.at(x / 32, y / 32)
      const dirt = wide.at(x / 64, y / 64) * 0.65 + blot * 0.35
      const gap = second - nearest
      if (dirt < 0.25 + (grain - 0.5) * 0.02) {
        mat[i] = MAT.water
        shade[i] = 0.62 + grain * 0.12
        bump[i] = 0
      } else if (dirt > 0.52 + grain * 0.16) {
        // Ziemia z drobnymi kamykami.
        const pebble = clamp01((wave * 0.5 + grain * 0.5 - 0.62) * 7)
        mat[i] = pebble > 0.5 ? MAT.slab : MAT.earth
        shade[i] = 0.42 + grain * 0.3 + grit * 0.22 + pebble * 0.12
        bump[i] = 0.4 + grain * 0.35 + grit * 0.3 + pebble * 0.45 + blot * 0.3
      } else if (gap < 3 + grain * 2.6) {
        mat[i] = blot > 0.62 ? MAT.moss : MAT.mortar
        shade[i] = 0.18 + grain * 0.2 + grit * 0.12 + (blot > 0.62 ? 0.25 : 0)
        bump[i] = grain * 0.2 + grit * 0.16
      } else {
        const mossy = blot > 0.68 && grain * 0.6 + wave * 0.4 > 0.5
        const bevel = ease(clamp01((gap - 3) / 9))
        const pit = clamp01((grain * 0.6 + grit * 0.4 - 0.72) * 7)
        mat[i] = mossy ? MAT.moss : MAT.slab
        shade[i] = (0.44 + hash2(owner, 46) * 0.42) * (0.78 + grain * 0.22 + grit * 0.16) * (1 - pit * 0.4) + (mossy ? 0.12 : 0)
        bump[i] =
          0.3 + bevel * 0.5 + grain * 0.2 + grit * 0.14 + (hash2(owner, 48) - 0.5) * 0.02 * (sx - cx * span) + (hash2(owner, 49) - 0.5) * 0.02 * (sy - cy * span) - pit * 0.35 + (mossy ? 0.2 + grit * 0.3 : 0)
      }
    }
  }
  return finish({ width: side, height: side, loops: true, bump, shade, mat })
}

export const SMOKE_SIDE = 128

/** Kłęby dymu: gładki, powtarzalny szum 128 × 128. */
export function bakeSmoke(): Uint8Array {
  const layers = [8, 16, 32, 64].map((cells, i) => ({ field: new Field(cells, cells, 51 + i), step: SMOKE_SIDE / cells, share: [0.5, 0.28, 0.14, 0.08][i] }))
  return Uint8Array.from({ length: SMOKE_SIDE * SMOKE_SIDE }, (_, i) => {
    const x = i % SMOKE_SIDE
    const y = Math.floor(i / SMOKE_SIDE)
    const v = layers.reduce((sum, { field, step, share }) => sum + field.at(x / step, y / step) * share, 0)
    return clamp01((v - 0.22) * 1.8) * 255
  })
}

import { sprayLine } from '../render/plan.ts'
import { C, type Color } from '../render/palette.ts'
import { Brush, hash2, type PixelBuffer } from '../render/spray.ts'
import { drawKey } from '../render/sprites.ts'

/** Rysunek z liter: każda litera to kolor z legendy, a kropka jest pusta. */
function stamp(buffer: PixelBuffer, rows: readonly string[], legend: Record<string, Color>, x = 0, y = 0): void {
  rows.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) {
      const color = legend[row[dx]]
      if (color !== undefined) buffer.set(x + dx, y + dy, color)
    }
  })
}

const HEART = [
  '..##...##..',
  '.#oo#.#oo#.',
  '#owoo#oooo#',
  '#oooooooor#',
  '#oooooooor#',
  '.#ooooorr#.',
  '..#ooorr#..',
  '...#orr#...',
  '....#r#....',
  '.....#.....',
]
export const HEART_SIZE = [11, 10] as const

export function drawHeart(buffer: PixelBuffer, full: boolean): void {
  stamp(
    buffer,
    HEART,
    full ? { '#': C.red, o: C.rose, r: C.red, w: C.white } : { '#': C.brown, o: C.black, r: C.black, w: C.black },
  )
}

const SMALL_HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']
export const SMALL_HEART_SIZE = [7, 6] as const

export function drawSmallHeart(buffer: PixelBuffer, full: boolean): void {
  stamp(buffer, SMALL_HEART, { '#': full ? C.rose : C.brownDark })
}

const BOOT = [
  '.#####....',
  '.#ooo#....',
  '.#ooo#....',
  '.#ooo#....',
  '.#oooo##..',
  '.#oooooo#.',
  '.#########',
  '.###..####',
]
export const BOOT_SIZE = [10, 8] as const

export function drawBoot(buffer: PixelBuffer, ready: boolean): void {
  stamp(buffer, BOOT, ready ? { '#': C.greenLight, o: C.green } : { '#': C.moss, o: C.black })
}

const STAR = ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.']
export const STAR_SIZE = [7, 7] as const

export function drawStar(buffer: PixelBuffer): void {
  stamp(buffer, STAR, { '#': C.yellow })
}

export function drawKeyIcon(buffer: PixelBuffer): void {
  drawKey(buffer, { x: buffer.width / 2 - 1, y: buffer.height / 2 + 4, scale: 0.86, seed: 5 }, -0.6)
}

/** Ramka okna „psiknięta" sprayem. */
export function drawFrame(buffer: PixelBuffer, color: Color, seed: number): void {
  const right = buffer.width - 2
  const bottom = buffer.height - 2
  sprayLine(buffer, 0, 0, right, 0, color, seed)
  sprayLine(buffer, 0, bottom, right, bottom, color, seed + 1)
  sprayLine(buffer, 0, 0, 0, bottom, color, seed + 2)
  sprayLine(buffer, right, 0, right, bottom, color, seed + 3)
}

const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, 0]],
  2: [[-1, 1], [1, -1]],
  3: [[-1, 1], [0, 0], [1, -1]],
  4: [[-1, 1], [1, 1], [-1, -1], [1, -1]],
  5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]],
}

export type DieOwner = 'player' | 'rat'

/**
 * Kostka. `spin` to obrót w radianach (0 = leży płasko). Ścianka 0 na kostce
 * szczura oznacza pudło i jest narysowana jako krzyżyk.
 */
export function drawDie(buffer: PixelBuffer, owner: DieOwner, face: number, spin: number): void {
  const half = Math.min(buffer.width, buffer.height) / 2 - 4
  const x = buffer.width / 2
  const y = buffer.height / 2
  const brush = new Brush(buffer, { x, y, scale: 1, seed: 3 })
  const cos = Math.cos(spin)
  const sin = Math.sin(spin)
  const at = (u: number, v: number): [number, number] => [u * cos - v * sin, u * sin + v * cos]
  const body =
    owner === 'player'
      ? { fill: C.pale, speck: C.white, edge: C.steel, specks: 0.5 }
      : { fill: C.brown, speck: C.brownDark, edge: C.rose, specks: 0.35 }
  const mark = owner === 'player' ? { fill: C.black } : { fill: C.yellow, speck: C.orange, specks: 0.25 }
  brush.poly([at(-half, -half), at(half, -half), at(half, half), at(-half, half)], body, 0.5)
  if (face === 0) {
    const r = half * 0.5
    for (const s of [-1, 1]) {
      const [ax, ay] = at(-r, -r * s)
      const [bx, by] = at(r, r * s)
      brush.line(ax, ay, bx, by, 1.5, 1.5, { fill: C.grey, speck: C.greyDark, specks: 0.2 }, 0.3)
    }
    return
  }
  for (const [u, v] of PIPS[face]) {
    const [px, py] = at(u * half * 0.56, v * half * 0.56)
    brush.ellipse(px, py, 2.1, 2.1, mark, 0.25)
  }
}

/** Klawisz do wciśnięcia przy uniku (sama litera jest tekstem na wierzchu). */
export function drawKeycap(buffer: PixelBuffer, color: Color): void {
  const { width, height } = buffer
  for (let y = 1; y < height - 5; y++) {
    for (let x = 1; x < width - 2; x++) if (hash2(x, y) < 0.09) buffer.set(x, y, C.moss)
  }
  drawFrame(buffer, color, 40)
  sprayLine(buffer, 1, height - 5, width - 3, height - 5, color, 51)
}

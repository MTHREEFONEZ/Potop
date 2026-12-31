import type { Cell } from '../game/types.ts'
import { dim, pack, sheer, tones, type Color } from './palette.ts'
import type { Eye } from './raycast.ts'
import { hash2 } from './spray.ts'
import type { View } from './view.ts'

// Wyrwa w murze, którą widzi tylko Czarna dama: poszarpana dziura w ceglanym licu,
// pęknięcia wokół niej, a w środku mrok i wirująca plazma.

/** Bok kwadratu wzoru w płytkach lochu; blisko i daleko dzieli się tak, żeby miał kilka pikseli. */
const GRID = 1 / 56
const SMALLEST = 3
const LARGEST = 8
/** Połowa szerokości i wysokość pola, na którym mieści się dziura razem z pęknięciami. */
const HALF = 0.19
const TALL = 0.4
/** Środek i promienie dziury. */
const HOLE = { h: 0.165, wide: 0.112, tall: 0.168 } as const
/** Grubość muru, którą widać w dziurze z ukosa. */
const THICK = 0.06
const SECTORS = 13
const CRACKS = 8

const VOID: readonly Color[] = [pack('#040208'), pack('#0c0714'), pack('#1b0f2b')]
const MIST: readonly Color[] = [pack('#24394f'), pack('#4b8199'), pack('#a5e2f0')]
/** Zza muru sączy się ciepłe światło, gdy po drugiej stronie płoną pochodnie. */
const EMBERS: readonly Color[] = [pack('#4a2413'), pack('#9a5420'), pack('#f0a848')]
const BRICK = tones(6, '#1f1413', '#573a31', '#94705a', '#d6b893')
const CHALK = pack('#d8cfbd')
const CRACK = sheer(pack('#080508'), 0.92)

/** Drobiny tynku, które sypią się z brzegów. */
export const DUST_MOTES = tones(3, '#5d5348', '#a99c88', '#e0d6c4')

export interface Breach {
  /** Punkt podłogi pod środkiem dziury. */
  middle: Cell
  /** Kierunek w głąb muru i w prawo wzdłuż niego. */
  into: Cell
  along: Cell
  /** Na ile dziura jest otwarta: 0 – same rysy, 1 – cała. */
  open: number
  /** Jasność cegieł (0–1). */
  light: number
  /** Czy po drugiej stronie płoną pochodnie. */
  warm: boolean
  seed: number
}

/** Kolor kwadratu wzoru; 0 – w tym miejscu widać zwykły mur. `lean` to kierunek, z którego patrzy oko. */
function colorAt(u: number, h: number, { open, light, warm, seed }: Breach, lean: readonly [number, number], time: number, grain: number): Color {
  const edgeAt = (x: number, y: number): number => {
    const [a, v] = [x / HOLE.wide, (y - HOLE.h) / HOLE.tall]
    const turn = (Math.atan2(v, a) / (Math.PI * 2) + 1) * SECTORS
    const sector = Math.floor(turn) % SECTORS
    const next = (sector + 1) % SECTORS
    const part = turn - Math.floor(turn)
    const jag = hash2(sector, seed) * (1 - part) + hash2(next, seed) * part
    return Math.hypot(a, v) - open * (0.7 + jag * 0.52)
  }
  const d = edgeAt(u, h)
  if (d < 0 && open > 0.12) {
    // Z ukosa widać grubość muru: dalszy brzeg dziury jest przesunięty.
    if (edgeAt(u + lean[0] * THICK, h + lean[1] * THICK) > -0.04) return dim(BRICK[grain > 0.6 ? 2 : 1], light * 0.75)
    const swirl =
      Math.sin(u * 62 + time * 1.4 + Math.sin(h * 38 - time * 1.1) * 1.6) * Math.sin(h * 44 - time * 2 + u * 21) * 0.6 +
      Math.sin((u + h) * 30 + time * 0.8) * 0.25 +
      (grain - 0.5) * 0.5
    const glow = swirl - Math.max(0, -d - 0.14) * 0.55
    const bright = warm && h < 0.2 ? EMBERS : MIST
    return glow > 0.62 ? bright[2] : glow > 0.42 ? bright[1] : glow > 0.2 ? bright[0] : VOID[grain > 0.75 ? 2 : glow > -0.2 ? 1 : 0]
  }
  if (d < (0.05 + grain * 0.24) * open) {
    // Wyłamane cegły i odprysły tynk.
    if (grain > 0.88) return dim(CHALK, light)
    return dim(BRICK[Math.min(5, Math.floor(grain * 3.6) + (h < HOLE.h ? 1 : 0))], light)
  }
  const [a, v] = [u / HOLE.wide, (h - HOLE.h) / HOLE.tall]
  const r = Math.hypot(a, v)
  const angle = Math.atan2(v, a)
  for (let i = 0; i < CRACKS; i++) {
    const way = ((i + hash2(i, seed + 5) * 0.8) / CRACKS) * Math.PI * 2 + (hash2(Math.floor(r * 6), seed + i) - 0.5) * 0.36
    const off = Math.abs(((angle - way + Math.PI * 5) % (Math.PI * 2)) - Math.PI) * r
    const long = 1.05 + hash2(i, seed + 9) * 0.55
    if (r < long && off < 0.13 * (1.15 - r / long)) return CRACK
  }
  return 0
}

/** Maluje wyrwę na płaszczyźnie muru. `isOpen` mówi, czy nic jej nie zasłania. */
export function drawBreach(view: View, eye: Eye, breach: Breach, time: number, isOpen: (x: number, y: number, z: number) => boolean): void {
  const { middle, into, along } = breach
  const toX = middle.x - eye.x
  const toY = middle.y - eye.y
  const away = toX * into.x + toY * into.y
  if (away < 0.02) return
  const aside = toX * along.x + toY * along.y

  let size = GRID
  while ((size * eye.focal) / away < SMALLEST) size *= 2
  while ((size * eye.focal) / away > LARGEST) size /= 2
  const columns = Math.ceil((HALF * 2) / size)
  const rows = Math.ceil(TALL / size)
  const beat = Math.floor(time * 7) / 7
  // Od oka w głąb: patrząc z lewej, widać prawy bok dziury.
  const lean = [Math.max(-1.4, Math.min(1.4, -aside / Math.max(0.12, away))), Math.max(-1, Math.min(1, (eye.h - HOLE.h) / Math.max(0.12, away)))] as const
  const colors = new Uint32Array(columns * rows)
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      colors[row * columns + column] = colorAt((column + 0.5) * size - HALF, (row + 0.5) * size, breach, lean, beat, hash2(column + breach.seed, row))
    }
  }

  for (let x = view.minX; x < view.maxX; x++) {
    const side = (x + 0.5 - eye.center) / eye.focal
    const dx = eye.fx - eye.fy * side
    const dy = eye.fy + eye.fx * side
    const steep = dx * into.x + dy * into.y
    if (steep < 0.02) continue
    const z = away / steep
    if (z < 0.02) continue
    const column = Math.floor(((dx * along.x + dy * along.y) * z - aside + HALF) / size)
    if (column < 0 || column >= columns) continue
    const from = Math.max(view.minY, Math.floor(eye.horizon + (eye.focal * (eye.h - TALL)) / z))
    const to = Math.min(view.maxY - 1, Math.ceil(eye.horizon + (eye.focal * eye.h) / z))
    for (let y = from; y <= to; y++) {
      const row = Math.floor((eye.h + ((eye.horizon - y - 0.5) * z) / eye.focal) / size)
      if (row < 0 || row >= rows) continue
      const color = colors[row * columns + column]
      if (color !== 0 && isOpen(x, y, z)) view.set(x, y, color)
    }
  }
}

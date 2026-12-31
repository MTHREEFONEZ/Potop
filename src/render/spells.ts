import { SIGIL_LINES, type Point } from '../game/spells.ts'
import type { SpellKind } from '../game/types.ts'
import { smooth } from './camera.ts'
import { drawBurst, drawEmber } from './effects.ts'
import { C, dim, pack, tones, type Color } from './palette.ts'
import { hash2, type PixelBuffer, type Surface } from './spray.ts'

// Zaklęcia: pergamin ze znakiem, jego spalenie i to, co znak robi potworowi.

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v))
const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/** Pergamin w pikselach gry i odstęp jego dolnej krawędzi od dołu ekranu (pod nim jest panel walki). */
export const SCROLL = { width: 156, height: 104, bottom: 72 } as const
/** Gdzie na pergaminie zaczyna się znak i ile pikseli ma jego jednostka. */
const SIGIL = { left: 24, top: 12, scale: 1.1 } as const

export const toSigil = (x: number, y: number): Point => [(x - SIGIL.left) / SIGIL.scale, (y - SIGIL.top) / SIGIL.scale]
const toScroll = ([x, y]: Point): Point => [SIGIL.left + x * SIGIL.scale, SIGIL.top + y * SIGIL.scale]

const PAPER = tones(7, '#2e1c14', '#5b3b25', '#8d653f', '#b98f5c', '#d3ad76')
const CHAR = pack('#140c0c')
const GUIDE = pack('#4f2f22')
const INK_DARK = pack('#4f101f')
const PAIN = tones(4, '#7c1620', '#d9434d', '#ff6a55', '#ffd0a8')
const PAIN_MOTES: readonly Color[] = [C.red, PAIN[2], C.purple, PAIN[3], PAIN[1]]
const EMBER = tones(3, '#c2282d', '#ff7a2d', '#ffe27a')

/** Kwadratowe ziarno sprayu. */
function blot(target: Surface, x: number, y: number, size: number, color: Color): void {
  const left = Math.round(x - size / 2)
  const top = Math.round(y - size / 2)
  for (let dy = 0; dy < size; dy++) for (let dx = 0; dx < size; dx++) target.set(left + dx, top + dy, color)
}

/** Kiedy ogień dojdzie do ziarna pergaminu (0–1): najpierw brzegi, na końcu środek. */
function burnsAt(x: number, y: number): number {
  const edge = Math.min(x, SCROLL.width - x, (y * SCROLL.width) / SCROLL.height, ((SCROLL.height - y) * SCROLL.width) / SCROLL.height)
  return clamp01((edge / (SCROLL.width / 2)) * 0.72 + hash2(Math.floor(x / 4) + 9, Math.floor(y / 4)) * 0.28)
}

/** Stary pergamin z postrzępionym brzegiem. `burn` od 0 do 1 to postęp ognia. */
function drawPaper(target: Surface, left: number, top: number, burn = 0): void {
  const { width, height } = SCROLL
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [gx, gy] = [Math.floor(x / 3), Math.floor(y / 3)]
      const inX = Math.min(x, width - 1 - x)
      const inY = Math.min(y, height - 1 - y)
      if (inX < hash2(gy, x < width / 2 ? 11 : 12) * 5 || inY < hash2(gx, y < height / 2 ? 13 : 14) * 4) continue
      let color = 0
      if (burn > 0) {
        const left = burnsAt(x, y) - burn * 1.2
        if (left < 0) continue
        if (left < 0.05) color = EMBER[hash2(gx, gy) < 0.5 ? 1 : 2]
        else if (left < 0.13) color = CHAR
      }
      if (!color) {
        const worn = clamp01((Math.min(inX, inY) - 2) / 16)
        const stain = Math.sin(gx * 0.31 + gy * 0.17) * Math.sin(gy * 0.29 - gx * 0.09) * 0.12
        const tone = 0.32 + worn * 0.42 + stain + (hash2(gx, gy + 50) - 0.5) * 0.2
        color = PAPER[Math.max(0, Math.min(PAPER.length - 1, Math.floor(tone * PAPER.length)))]
      }
      target.set(left + x, top + y, color)
    }
  }
}

const LETTERS = {
  S: ['.####', '##...', '.###.', '...##', '####.'],
  K: ['##.##', '####.', '###..', '####.', '##.##'],
} as const

function drawLetter(target: Surface, letter: keyof typeof LETTERS, x: number, y: number, color: Color): void {
  LETTERS[letter].forEach((row, dy) => [...row].forEach((dot, dx) => dot === '#' && target.set(Math.round(x) + dx, Math.round(y) + dy, color)))
}

/** Pergamin, na którym gracz rysuje: blady ślad znaku, start (S), koniec (K) i to, co już narysował. */
export function drawSpellScroll(buffer: PixelBuffer, spell: SpellKind, stroke: readonly Point[], time: number): void {
  drawPaper(buffer, 0, 0)
  const line = SIGIL_LINES[spell]
  line.forEach((point, i) => {
    if (i % 5 < 3) blot(buffer, ...toScroll(point), 2, GUIDE)
  })
  const [start, end] = [toScroll(line[0]), toScroll(line[line.length - 1])]
  if (stroke.length === 0) {
    // Iskra biegnie po śladzie i pokazuje, w którą stronę rysować.
    const head = ((time * 0.4) % 1.15) * line.length
    for (let i = 0; i < 22; i++) {
      const point = line[Math.floor(head) - i]
      if (point) blot(buffer, ...toScroll(point), i < 7 ? 3 : 2, PAIN[i < 7 ? 1 : 0])
    }
  }
  blot(buffer, ...start, time % 0.6 < 0.3 && stroke.length === 0 ? 7 : 5, PAIN[1])
  blot(buffer, ...end, 5, INK_DARK)
  drawLetter(buffer, 'S', start[0] - 10, start[1] - 3, INK_DARK)
  drawLetter(buffer, 'K', end[0] + 5, end[1] - 1, INK_DARK)

  // Najpierw ciemny brzeg całej linii, a potem żar w środku.
  const inked = stroke.flatMap((point, i): Point[] => {
    const [x, y] = toScroll(point)
    const [px, py] = i > 0 ? toScroll(stroke[i - 1]) : [x, y]
    const steps = Math.max(1, Math.ceil(Math.hypot(x - px, y - py)))
    return Array.from({ length: steps }, (_, k) => [mix(px, x, (k + 1) / steps), mix(py, y, (k + 1) / steps)])
  })
  for (const [x, y] of inked) blot(buffer, x, y, 5, INK_DARK)
  inked.forEach(([x, y], i) => blot(buffer, x, y, 3, PAIN[1 + Math.floor(hash2(i >> 2, Math.floor(time * 9)) * 1.8)]))
}

/** Świecący znak; (x, y) to jego środek, a `solid` mniejsze od 1 rozsypuje go w pył. */
function drawSigil(target: Surface, spell: SpellKind, x: number, y: number, scale: number, wide: number, time: number, solid = 1): void {
  const line = SIGIL_LINES[spell]
  const beat = Math.floor(time * 12)
  const each = (size: number, colorOf: (i: number) => Color) =>
    line.forEach(([u, v], i) => {
      if (hash2(i >> 1, 5) < solid) blot(target, x + (u - 50) * scale, y + (v - 38) * scale, size, colorOf(i))
    })
  each(wide + 2, () => PAIN[0])
  each(wide, (i) => PAIN[2 + Math.floor(hash2(i >> 3, beat) * 2)])
}

/** Chwile rzucania zaklęcia w ms: znak rozbłyska, pergamin płonie, a znak leci w potwora. */
const CAST = { ignite: 160, burnt: 950, leaves: 820 } as const

/** Pergamin płonie od brzegów, a znak odrywa się od niego i wbija w potwora (`foe` to miejsce na ekranie). */
export function drawSpellCast(front: PixelBuffer, spell: SpellKind, elapsed: number, length: number, foe: { x: number; y: number }, scale: number): void {
  const time = elapsed / 1000
  const left = Math.round((front.width - SCROLL.width) / 2)
  const top = front.height - SCROLL.bottom - SCROLL.height
  const burn = clamp01((elapsed - CAST.ignite) / (CAST.burnt - CAST.ignite))
  if (burn < 1) drawPaper(front, left, top, burn)
  // Iskry i popiół odrywają się tam, gdzie akurat jest ogień.
  for (let i = 0; i < 90; i++) {
    const x = hash2(i, 61) * SCROLL.width
    const y = hash2(i, 62) * SCROLL.height
    const age = (burn * 1.2 - burnsAt(x, y)) * 2.6
    if (age <= 0 || age >= 1) continue
    drawEmber(front, left + x + Math.sin(age * 6 + i) * 5 * scale, top + y - age * 30 * scale, scale * 2.4, age, i % 3 ? EMBER : ASH)
  }
  const fly = clamp01((elapsed - CAST.leaves) / (length - CAST.leaves)) ** 2
  const from = { x: left + SIGIL.left + 50 * SIGIL.scale, y: top + SIGIL.top + 38 * SIGIL.scale }
  const swell = 1 + Math.sin(clamp01(elapsed / CAST.leaves) * Math.PI) * 0.06
  drawSigil(front, spell, mix(from.x, foe.x, fly), mix(from.y, foe.y, fly), SIGIL.scale * mix(swell, 0.2, fly), fly > 0.6 ? 2 : 3, time)
}
const ASH = tones(3, '#1c1616', '#3a2f2f', '#6d5a50')

/** Ból: znak wypala się na potworze, a po ciele biegają czerwone pęknięcia. */
export function drawSpellHit(front: PixelBuffer, spell: SpellKind, elapsed: number, foe: { x: number; y: number }, scale: number): void {
  const time = elapsed / 1000
  const { x, y } = foe
  const reach = front.height * 0.24
  const fading = 1 - smooth((elapsed - 650) / 450)
  // Pęknięcia łamią się od nowa co chwilę, jak rysowane klatka po klatce.
  const beat = Math.floor(elapsed / 85)
  for (let i = 0; i < 9 && fading > 0; i++) {
    if (hash2(i, beat + 7) > 0.35 + fading * 0.6) continue
    let angle = ((i + hash2(i, beat)) / 9) * Math.PI * 2
    let [px, py] = [x, y]
    const joints = 5
    for (let j = 0; j < joints; j++) {
      angle += (hash2(i * 9 + j, beat + 3) - 0.5) * 1.5
      const long = (reach / joints) * (0.6 + hash2(i * 9 + j, beat + 4) * 0.7)
      const [nx, ny] = [px + Math.cos(angle) * long, py + Math.sin(angle) * long]
      const steps = Math.ceil(long)
      for (let s = 0; s < steps; s++) blot(front, mix(px, nx, s / steps), mix(py, ny, s / steps), j < 2 ? 3 : 2, PAIN[j < 2 ? 3 : j < 4 ? 2 : 1])
      ;[px, py] = [nx, ny]
    }
  }
  const brand = 1 - clamp01((elapsed - 500) / 600)
  if (brand > 0) drawSigil(front, spell, x, y, 0.2 + smooth(elapsed / 260) * 0.24, 2, time, brand)
  drawBurst(front, x, y, elapsed / 850, 83, { count: 110, reach: front.height * 0.42, fall: front.height * -0.06, colors: PAIN_MOTES, size: scale * 2.6 })
}

const STAR = [C.yellow, dim(C.yellow, 0.6)] as const

/** Gwiazdki krążące nad głową ogłuszonego potwora. `behind` rysuje te, które są akurat za nią. */
export function drawDizzyStars(target: Surface, x: number, y: number, reach: number, size: number, time: number, strength: number, behind: boolean): void {
  const wide = Math.max(1, Math.round(size))
  for (let i = 0; i < 4; i++) {
    const angle = time * 4.4 + (i * Math.PI) / 2
    if (Math.sin(angle) < 0 !== behind || (i + 1) / 4 > strength + 0.01) continue
    const sx = x + Math.cos(angle) * reach
    const sy = y + Math.sin(angle) * reach * 0.3 + Math.sin(time * 6 + i) * size * 0.5
    const color = STAR[behind ? 1 : 0]
    blot(target, sx, sy, wide, C.white)
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) blot(target, sx + dx * wide, sy + dy * wide, wide, color)
  }
}

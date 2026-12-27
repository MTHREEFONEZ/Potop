import { CREASE, GOLD, LEATHER, NAIL, PIT, SKIN, STEEL } from './inks.ts'
import { C, tones, type PlayerLook } from './palette.ts'
import { Brush, type BrushOptions, type Ink, type Surface } from './spray.ts'

// Wolna ręka gracza: podnosi przedmioty, chowa je do kieszeni i walczy sztyletem.

/** Tkanina płaszcza: drobny splot biegnący w kierunku `turn`. */
export const clothOf = (look: PlayerLook, turn: number): Ink => ({
  ramp: look.cloth,
  edge: C.black,
  streak: { turn, wide: 0.55, long: 5, depth: 0.16 },
})

/** Fałdy materiału: miękki cień, a obok niego jaśniejszy grzbiet. Każda to [x1, y1, x2, y2, grubość]. */
export function drawFolds(b: Brush, look: PlayerLook, folds: readonly (readonly [number, number, number, number, number])[]): void {
  const shade: Ink = { ramp: [look.cloth[0], look.cloth[1]], alpha: 0.42 }
  const ridge: Ink = { ramp: [look.cloth[7], look.cloth[8]], alpha: 0.3 }
  for (const [ax, ay, bx, by, wide] of folds) {
    const long = Math.hypot(bx - ax, by - ay) || 1
    const nx = ((ay - by) / long) * wide * 1.3
    const ny = ((bx - ax) / long) * wide * 1.3
    b.line(ax + nx, ay + ny, bx + nx, by + ny, wide * 0.8, 0.2, ridge, 0.9)
    b.line(ax, ay, bx, by, wide, 0.25, shade, 0.9)
  }
}

/**
 * Lewa ręka wysunięta z dołu po lewej. Punkt (0, 0) to miejsce, w którym stykają
 * się palce. `grip` 0 – palce rozwarte, 1 – zaciśnięte. `held` rysuje trzymany
 * przedmiot, tak żeby palce znalazły się na jego wierzchu.
 */
export function drawFreeHand(buffer: Surface, options: BrushOptions, look: PlayerLook, grip: number, held?: () => void): void {
  const b = new Brush(buffer, { sun: [0.6, 0.5, 0.62], ...options })
  const spread = 1 - grip
  const cloth = clothOf(look, 0.95)
  // Rękaw sięga daleko poza ekran, żeby nigdy nie było widać jego końca.
  b.poly([[-108, -116], [-60, -132], [-13, -34], [-34, -25]], cloth)
  drawFolds(b, look, [[-33, -34, -52, -66, 1.6], [-19, -40, -29, -58, 1.3], [-46, -50, -70, -92, 1.9], [-37, -72, -46, -96, 1.7]])
  b.line(-24, -27, -20, -22, 8.6, 9, SKIN)
  b.poly([[-38, -29], [-11, -40], [-7.4, -32.4], [-33.4, -20.6]], { ...cloth, streak: undefined }, 0.4, 0.14)
  b.ellipse(-18, -20.6, 10.4, 9, SKIN)
  b.ellipse(-13, -16, 7.6, 6.6, { ...SKIN, edge: undefined })

  // Kciuk jest pod przedmiotem, reszta palców na nim.
  b.line(-19, -15, -7 - spread * 5, -2 + spread * 2, 3.1, 2.4, SKIN)
  b.line(-7 - spread * 5, -2 + spread * 2, -1.5 - spread * 4, 1 + spread * 3, 2.4, 1.9, SKIN)
  b.ellipse(-1.9 - spread * 4, 1.6 + spread * 3, 1.3, 1, NAIL, 0.3)
  held?.()
  const fingers: readonly (readonly [number, number, number, number])[] = [
    [-10, -13, 1.5, -1],
    [-8, -16.5, 4, -4.5],
    [-8, -20, 4, -9],
    [-9, -23.5, 1.5, -13.5],
  ]
  fingers.forEach(([ax, ay, bx, by], i) => {
    const tipX = bx + spread * (5 - i * 0.6)
    const tipY = by + spread * (3.5 - i * 1.6)
    const midX = (ax + tipX) / 2 + 0.6
    const midY = (ay + tipY) / 2 + 1.2
    b.line(ax, ay, midX, midY, 2.8, 2.5, SKIN)
    b.line(midX, midY, tipX, tipY, 2.5, 2, SKIN)
    b.line(midX - 0.9, midY + 1.6, midX + 0.8, midY - 1, 0.16, 0.12, CREASE, 0.2)
    b.ellipse(tipX - 0.2, tipY + 0.4, 1.3, 1.1, NAIL, 0.3)
  })
}

/**
 * Pięść ze sztyletem. Punkt (0, 0) to środek pięści, a ostrze idzie w górę.
 * `turn` obraca nadgarstek z ostrzem, a przedramię podąża za nim tylko trochę.
 */
export function drawDaggerHand(buffer: Surface, options: BrushOptions, look: PlayerLook): void {
  const sun = [0.66, 0.42, 0.62] as const
  const cloth = clothOf(look, 1.5)
  const arm = new Brush(buffer, { sun, ...options, turn: Math.max(-0.75, (options.turn ?? 0) * 0.42 - 0.12) })
  arm.poly([[-9, -8], [9, -8], [20, -130], [-20, -130]], cloth)
  drawFolds(arm, look, [[-6, -16, -9, -42, 1.4], [3, -16, 2, -34, 1.2], [8, -20, 12, -52, 1.5], [-3, -40, -7, -76, 1.8]])
  arm.line(0, -10, 0, -4, 7.4, 7.4, SKIN)
  arm.poly([[-11, -15], [11, -15], [10, -7.6], [-10, -7.6]], { ...cloth, streak: undefined }, 0.4, 0.12)
  const b = new Brush(buffer, { sun, ...options })
  // Ostrze: dwie płaszczyzny schodzą się w grzbiet, więc jedna jest zawsze jaśniejsza.
  b.poly([[-3.4, 9], [0, 9], [0, 52], [-2.8, 41]], STEEL, 0.3, -0.28)
  b.poly([[0, 9], [3.4, 9], [2.8, 41], [0, 52]], STEEL, 0.3, 0.26)
  b.line(0, 10, 0, 34, 0.35, 0.2, { ramp: tones(3, '#3b4452', '#7c8b9a') }, 0.2)
  // Jelec, rękojeść i głowica.
  b.line(-8, 8.4, 8, 8.4, 1.8, 1.8, GOLD)
  for (const s of [-1, 1]) b.ellipse(s * 8.6, 8.8, 2, 2, GOLD)
  b.line(0, 8, 0, -10, 2.5, 2.7, LEATHER)
  b.ellipse(0, -11.6, 3.3, 2.8, GOLD)

  b.ellipse(0, -1.4, 8.4, 7.8, SKIN)
  for (let i = 0; i < 4; i++) {
    const y = 4.6 - i * 3.7
    b.line(7, y - 0.6, -0.6, y, 2.3, 2.2, SKIN)
    b.line(-0.6, y, -5.8, y - 0.5, 2.2, 1.9, SKIN)
    b.line(-0.4, y + 1.8, -0.2, y - 0.4, 0.16, 0.12, CREASE, 0.2)
  }
  b.line(-7.4, 0.6, -1.6, 5.8, 2.7, 2.2, SKIN)
  b.ellipse(-1.2, 6.2, 1.3, 1.1, NAIL, 0.3)
}

/** Miejsce kieszeni na rysunku płaszcza: tu celuje dłoń. */
export const POCKET = { x: -8, y: 27 }

/**
 * Skrawek własnego płaszcza przy biodrze, widziany kątem oka: tylko tyle, ile
 * trzeba, żeby zobaczyć kieszeń. Punkt (0, 0) leży na dolnej krawędzi ekranu.
 */
export function drawCoat(buffer: Surface, options: BrushOptions, look: PlayerLook): void {
  const b = new Brush(buffer, { sun: [0.6, 0.45, 0.66], ...options })
  const cloth = clothOf(look, 1.5)
  const seam: Ink = { ramp: [look.cloth[0]], alpha: 0.8 }
  // Druga poła chowa się pod pierwszą, więc widać tylko jej skraj.
  b.poly([[14, -20], [70, -20], [66, 14], [54, 30], [34, 39], [12, 42]], cloth, 0.6, -0.16)
  drawFolds(b, look, [[34, 36, 44, 4, 1.7], [50, 28, 60, 0, 1.6]])
  b.poly([[-76, -20], [27, -20], [24, 12], [17, 43], [-6, 46], [-34, 42], [-56, 30], [-70, 12]], cloth, 0.6, 0.04)
  drawFolds(b, look, [[-50, 30, -44, 0, 2], [-36, 40, -33, 12, 1.7], [-62, 18, -58, -4, 1.7], [12, 40, 14, 8, 1.6], [0, 45, 2, 32, 1.3]])
  // Obszyty brzeg z guzikami.
  b.line(14.4, 42, 21.4, 12, 0.35, 0.35, seam, 0.3)
  for (const [x, y] of [[19.4, 34], [22, 21]]) b.ellipse(x, y, 1.9, 1.9, GOLD, 0.2)
  // Pas na samym dole i rozchylony wlot kieszeni.
  b.poly([[-80, -6], [74, -6], [71, 5.6], [-75, 5.6]], LEATHER)
  for (let x = -70; x < 68; x += 4) b.line(x, 4, x + 1.8, 4, 0.28, 0.28, { ramp: [LEATHER.ramp[7]] }, 0.1)
  b.rect(16, -4, 28, 8.4, GOLD)
  b.rect(19, -1, 25, 5.4, PIT, 0.2)
  b.poly([[-27, 23], [8, 20], [9, 26], [2, 31], [-22, 34]], PIT, 0.5)
}

/** Wierzch kieszeni: rysowany po dłoni, więc przedmiot naprawdę w niej znika. */
export function drawPocket(buffer: Surface, options: BrushOptions, look: PlayerLook): void {
  const b = new Brush(buffer, { sun: [0.6, 0.45, 0.66], ...options })
  const cloth = clothOf(look, 1.5)
  b.poly([[-26, 27], [9, 23], [8, 5], [2, 1], [-20, 3], [-25, 8]], cloth, 0.4, 0.1)
  drawFolds(b, look, [[-19, 23, -17, 8, 1.1], [2, 21, 0, 7, 1.1]])
  b.line(-26, 27, 9, 23, 1.7, 1.7, { ...cloth, streak: undefined }, 0.3)
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    b.line(-23.6 + t * 29.4, 23 - t * 3.3, -21.6 + t * 29.4, 22.7 - t * 3.3, 0.32, 0.32, { ramp: [look.cloth[8]] }, 0.1)
  }
  b.ellipse(-8, 16, 1.7, 1.7, GOLD, 0.2)
}

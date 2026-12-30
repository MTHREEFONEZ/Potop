import type { ItemKind, WeaponKind } from '../game/types.ts'
import { GOLD, IRON, LEATHER, STEEL, WOOD } from './inks.ts'
import { tones } from './palette.ts'
import { Brush, type BrushOptions, type Ink, type Surface } from './spray.ts'
import { drawKey } from './sprites.ts'

/** Broń w dłoni: zwykły nóż ma każdy, a resztę trzeba zdobyć. */
export type Blade = WeaponKind | 'knife'

/** Skąd dokąd sięga ostrze, licząc od środka pięści – tędy biegnie smuga cięcia. */
export const BLADE_SPAN: Record<Blade, readonly [root: number, tip: number]> = {
  knife: [12, 36],
  daggers: [14, 51],
  sword: [20, 80],
  axe: [40, 68],
}

const RUST: Ink = { ramp: tones(5, '#2a211e', '#5b4a3f', '#8a7a6a', '#c3b8a6'), edge: IRON.edge, grain: 1 }

/** Broń ostrzem do góry; punkt (0, 0) to miejsce, w którym trzyma ją dłoń. */
export function paintBlade(b: Brush, blade: Blade): void {
  switch (blade) {
    case 'knife':
      b.poly([[-2.6, 7], [2.6, 7], [2.4, 30], [-1.6, 37]], RUST, 0.3, 0.08)
      b.line(-4, 7, 4, 7, 1.2, 1.2, IRON)
      b.line(0, 6, 0, -9, 2.4, 2.6, WOOD)
      break
    case 'daggers':
      // Dwie płaszczyzny schodzą się w grzbiet, więc jedna jest zawsze jaśniejsza.
      b.poly([[-3.4, 9], [0, 9], [0, 52], [-2.8, 41]], STEEL, 0.3, -0.28)
      b.poly([[0, 9], [3.4, 9], [2.8, 41], [0, 52]], STEEL, 0.3, 0.26)
      b.line(-8, 8.4, 8, 8.4, 1.8, 1.8, GOLD)
      b.line(0, 8, 0, -10, 2.5, 2.7, LEATHER)
      b.ellipse(0, -11.6, 3.3, 2.8, GOLD)
      break
    case 'sword':
      b.poly([[-4.6, 11], [0, 11], [0, 82], [-3.8, 72]], STEEL, 0.3, -0.3)
      b.poly([[0, 11], [4.6, 11], [3.8, 72], [0, 82]], STEEL, 0.3, 0.24)
      b.line(0, 13, 0, 60, 0.7, 0.4, { ramp: tones(3, '#3b4452', '#6b7a8a') }, 0.2)
      b.line(-14, 11, 14, 11, 2, 2, IRON)
      for (const s of [-1, 1]) b.ellipse(s * 14, 11.6, 2.8, 2.8, GOLD)
      b.line(0, 10, 0, -12, 2.6, 2.8, LEATHER)
      b.ellipse(0, -14, 3.8, 3.4, GOLD)
      break
    case 'axe':
      b.line(0, 70, 0, -22, 2.6, 3, WOOD)
      // Szeroki półksiężyc z jednej strony, a z drugiej kolec.
      b.poly([[2, 62], [9, 60], [6, 52], [2, 54]], IRON, 0.3)
      b.poly([[1, 64], [-13, 74], [-21, 62], [-21, 48], [-13, 36], [1, 48]], IRON, 0.3, 0)
      b.poly([[-13, 73], [-21, 62], [-21, 48], [-13, 37], [-17, 50], [-17, 60]], STEEL, 0.3, 0.2)
      b.rect(-3.6, 47, 3.6, 65, IRON, 0.3)
      break
  }
}

/** Szerokość leżącego przedmiotu w płytkach lochu i w jednostkach rysunku. */
export const ITEM_SIZE: Record<ItemKind, { tiles: number; width: number }> = {
  key: { tiles: 0.13, width: 20 },
  daggers: { tiles: 0.17, width: 54 },
  sword: { tiles: 0.27, width: 96 },
  axe: { tiles: 0.25, width: 92 },
}

/** Przedmiot na podłodze, w locie albo w palcach; `tilt` go obraca. */
export function drawItem(buffer: Surface, options: BrushOptions, item: ItemKind, tilt = 0): void {
  if (item === 'key') {
    drawKey(buffer, options, tilt)
    return
  }
  const { scale } = options
  // Broń leży w poprzek, więc chwyt jest po lewej, a ostrze po prawej.
  const lay = (turn: number, middle: number) => {
    const cos = Math.cos(turn)
    const sin = Math.sin(turn)
    paintBlade(new Brush(buffer, { ...options, x: options.x + sin * middle * scale, y: options.y - 5 * scale + cos * middle * scale, turn }), item)
  }
  if (item === 'daggers') {
    lay(tilt - 1.15, 20)
    lay(tilt + 1.15, 20)
  } else lay(tilt - 1.38, item === 'sword' ? 34 : 26)
}

import type { Wielded } from '../game/reducer.ts'
import type { ItemKind } from '../game/types.ts'
import { HELD } from './armory.ts'
import { drawCloseUp } from './closeup.ts'
import type { Model } from './model.ts'
import type { BrushOptions, Surface } from './spray.ts'

/** Broń w dłoni: zwykły nóż ma każdy, Papug pistolet z bagnetem, a resztę trzeba zdobyć. */
export type Blade = Wielded

/** Skąd dokąd sięga ostrze, licząc od środka pięści – tędy biegnie smuga cięcia. */
export const BLADE_SPAN: Record<Blade, readonly [root: number, tip: number]> = {
  knife: [12, 36],
  lance: [70, 138],
  torch: [26, 44],
  pick: [48, 66],
  claws: [12, 33],
  daggers: [14, 51],
  sword: [20, 80],
  axe: [40, 72],
  wrecker: [20, 94],
  pistol: [48, 76],
  'pistol-daggers': [46, 78],
  'pistol-sword': [48, 98],
  'pistol-axe': [34, 76],
  'pistol-wrecker': [44, 106],
}

/** Szerokość leżącego przedmiotu w płytkach lochu i w jednostkach rysunku. */
export const ITEM_SIZE: Record<ItemKind, { tiles: number; width: number }> = {
  key: { tiles: 0.13, width: 20 },
  pain: { tiles: 0.15, width: 24 },
  death: { tiles: 0.15, width: 24 },
  healing: { tiles: 0.15, width: 24 },
  daggers: { tiles: 0.17, width: 54 },
  sword: { tiles: 0.27, width: 96 },
  axe: { tiles: 0.25, width: 92 },
  wrecker: { tiles: 0.32, width: 112 },
}

/** Lepi przedmiot tak, jak leży: w poprzek, z chwytem po lewej i ostrzem po prawej. `tilt` go obraca. */
export function layItem(m: Model, item: ItemKind, tilt: number): void {
  if (item !== 'daggers' && item !== 'sword' && item !== 'axe' && item !== 'wrecker') {
    m.within([0, 4, 0], [0, 0, tilt], () => HELD[item](m))
    return
  }
  const lay = (turn: number, middle: number, z: number) =>
    m.within([Math.sin(turn) * middle, 5 - Math.cos(turn) * middle, z], [0, 0, turn], () => m.within([0, 0, 0], [0, 0.3, 0], () => HELD[item](m)))
  if (item === 'daggers') {
    lay(tilt - 1.15, 20, 0)
    lay(tilt + 1.15, 20, 4)
  } else lay(tilt - 1.38, item === 'sword' ? 34 : item === 'wrecker' ? 38 : 26, 0)
}

/** Przedmiot na podłodze albo w locie. */
export const drawItem = (buffer: Surface, options: BrushOptions, item: ItemKind, tilt = 0): void =>
  drawCloseUp(buffer, options, null, (m) => layItem(m, item, tilt))

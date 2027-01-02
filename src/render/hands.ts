import type { BodyKind } from '../game/types.ts'
import { HELD, stone } from './armory.ts'
import { drawCloseUp } from './closeup.ts'
import { BEAST_SKIN, cane, HUNTER_SKIN, ironNail, pierced } from './hunter.ts'
import { GOLD, LEATHER, PIT } from './inks.ts'
import { add, between, dye, dyeOf, flat, jointOf, type Dye, type Model, type Vec } from './model.ts'
import { GNOME_SKIN } from './krasnal.ts'
import { WELDER_SKIN } from './spawacz.ts'
import { C, sheer, tones, type Color, type PlayerLook } from './palette.ts'
import { Brush, type BrushOptions, type Ink, type Surface } from './spray.ts'
import type { Blade } from './weapons.ts'

// Ręce gracza widziane jego oczami: modele 3D z tych samych materiałów co cała postać.
// Osie: x w prawo, y w górę, z do widza; jednostki opisuje closeup.ts.

/** Co gracz widzi, gdy patrzy na siebie: ubranie, skórę i mankiety w swoim kolorze. */
export interface Outfit {
  /** Poły ubrania przy kieszeni, rysowane pędzlem. */
  cloth: readonly Color[]
  sleeve: Dye
  cuff: Dye
  skin: Dye
  nail: Dye
  /** Czy z mankietów zwisają kamienie światła, a przedramię okrywa futro. */
  shining: boolean
  /** Czy na rękawach został tynk ze ścian. */
  dusted?: boolean
  /** Czy rękę porasta sierść bestii. */
  furry?: boolean
  /** Czy ręka jest skrzydłem w piórach, a dłoń ptasią łapą. */
  feathered?: boolean
  /** Czy przedramię okrywa stalowa zbroja. */
  plated?: boolean
  /** Czy dłoń tkwi w grubej rękawicy spawacza, a wyżej jest psia sierść. */
  gloved?: boolean
  /** Drugi rękaw krasnala: z innego materiału i na innej ręce. Na palcu tej dłoni jest pierścień. */
  patched?: Dye
  ringed?: boolean
  /** Które dłonie są przebite na wylot. */
  holes: { left: boolean; right: boolean }
}

/** Ten sam strój dla ręki rysowanej w lustrze: dziura zostaje w swojej dłoni. */
export const mirrored = (outfit: Outfit): Outfit => ({ ...outfit, ...(outfit.patched && { sleeve: outfit.patched, patched: outfit.sleeve, ringed: !outfit.ringed }), holes: { left: outfit.holes.right, right: outfit.holes.left } })

const CRIMSON = tones(9, '#22060d', '#4f101c', '#862032', '#b8313c', '#e8695f')
const DUSK = tones(9, '#100c1a', '#211a33', '#3a2f50', '#574970', '#84739e')
const RED_CLOTH = dye('#d8464a', '#a5252f', '#631321')
const PALE = dye('#ffd9b3', '#ecb189', '#bb7562')
const FAIR = dye('#f6cfb0', '#d79f82', '#935a55')
const LINEN = dye('#fbf0d2', '#dcc597', '#9c7f58')
const FUR = dye('#8d6c4c', '#5c412f', '#35231b')
const TAWNY = dye('#dcab6a', '#a57442', '#5f3e25')
const BRASS = dye('#ffe58a', '#dba425', '#8a5a1c')
const SILVER = dye('#f2f6fa', '#a9b4c2', '#5f6a7c')
const WAX = dye('#fff6da', '#eacb9a', '#b98a5c')
const MOLTEN = dye('#fffbd8', '#fbe08a', '#d9a066')
const LEATHER_CORD = dye('#a86a4c', '#74443a', '#432630')
const WICK = flat('#1c1012')
const PIT_DARK = flat('#120a10')
const CHARCOAL = tones(9, '#0b0a0f', '#1c1a23', '#34323c', '#56535f', '#777380')
const LEATHERS = tones(9, '#170b07', '#34190f', '#5e321d', '#8a5230', '#b67d4e')
const PLUM_CLOTH = tones(9, '#140b12', '#2c1a26', '#4b2f40', '#6f485c', '#96708a')
const GRAVE = tones(9, '#050409', '#0e0b16', '#1d1929', '#322d44', '#4d4763')
/** Ciało i rękawy Czarnej damy lekko prześwitują. */
const misty = (material: Dye, alpha: number): Dye => ({ ...material, tones: material.tones.map((color) => sheer(color, alpha)) })
const PLASMA = misty(dye('#e6f8fd', '#9dc8da', '#54799a'), 0.8)
const SHROUD = misty(dye('#454058', '#201c2c', '#0e0b15'), 0.86)
const SKY = dye('#a6e4ff', '#4fa9e0', '#245a96')
const AZURE = dye('#5f9cf0', '#2a5cb8', '#152c66')
const QUILL = dye('#ffffff', '#dfe4ee', '#8f98b4')
const PLASTER = dye('#e6dfcf', '#b9ae9a', '#7a7064')

export const outfitOf = (hero: BodyKind, { light, main, dark }: PlayerLook, wounds = 0): Outfit => {
  const cuff = dyeOf([light, main, dark])
  const holes = { right: wounds > 0, left: wounds > 1 }
  if (hero === 'lowca') return { cloth: CHARCOAL, sleeve: HUNTER_SKIN.coat, cuff, skin: HUNTER_SKIN.skin, nail: dye('#f0cfae', '#c99a78', '#85563f'), shining: false, holes }
  if (hero === 'bestia') return { cloth: CHARCOAL, sleeve: BEAST_SKIN.fur, cuff, skin: BEAST_SKIN.hide, nail: BEAST_SKIN.claw, shining: false, furry: true, holes }
  if (hero === 'dama') return { cloth: GRAVE, sleeve: SHROUD, cuff, skin: PLASMA, nail: flat('#17121f'), shining: false, dusted: true, holes }
  if (hero === 'papug') return { cloth: CRIMSON, sleeve: SKY, cuff, skin: dye('#c2c4ca', '#85878f', '#4a4b55'), nail: dye('#6a6672', '#35323d', '#17151d'), shining: false, feathered: true, holes }
  if (hero === 'wernyhora') return { cloth: CRIMSON, sleeve: dye('#f4f8fc', '#a6b2c2', '#525e74'), cuff, skin: dye('#aab4c4', '#687284', '#343b4b'), nail: dye('#e9eff5', '#aeb8c6', '#6d778a'), shining: false, plated: true, holes }
  if (hero === 'spawacz') return { cloth: LEATHERS, sleeve: WELDER_SKIN.fur, cuff, skin: WELDER_SKIN.glove, nail: WELDER_SKIN.seam, shining: false, gloved: true, holes }
  if (hero === 'krasnal') return { cloth: PLUM_CLOTH, sleeve: GNOME_SKIN.plum, patched: GNOME_SKIN.moss, cuff, skin: GNOME_SKIN.skin, nail: GNOME_SKIN.blush, shining: false, holes }
  return hero === 'kmicic'
    ? { cloth: CRIMSON, sleeve: RED_CLOTH, cuff, skin: PALE, nail: dye('#fff1e0', '#ffdcc0', '#d9987c'), shining: false, holes }
    : { cloth: DUSK, sleeve: LINEN, cuff, skin: FAIR, nail: dye('#ffe6d6', '#f0bfa6', '#b5786c'), shining: true, holes }
}

/** Tkanina ubrania: drobny splot biegnący w kierunku `turn`. */
const clothOf = (outfit: Outfit, turn: number): Ink => ({
  ramp: outfit.cloth,
  edge: C.black,
  streak: { turn, wide: 0.55, long: 5, depth: 0.16 },
})

/** Przedramię od nadgarstka do łokcia: rękaw z wywiniętym mankietem, a u Szamanki także bransoleta, kamienie na sznurkach i futro. */
function forearm(m: Model, { shining, dusted, furry, feathered, plated, gloved, patched, nail, sleeve, cuff, skin }: Outfit, wrist: Vec, elbow: Vec): void {
  const at = (t: number) => between(wrist, elbow, t)
  const ring = (from: number, to: number, radius: number, material: Dye) => m.tube([at(from), at(to)], [radius], material, { sides: 8 })
  if (shining) {
    m.tube([wrist, at(0.12)], [5.4, 6.2], skin, { sides: 7 })
    ring(0.03, 0.065, 7, SILVER)
    m.tube([at(0.1), at(0.2), at(0.32), at(0.46), at(0.62)], [7.4, 10.2, 11.6, 12.4, 11], sleeve, { sides: 8 })
    m.tube([at(0.09), at(0.17)], [8.4, 9.6], cuff, { sides: 8 })
    m.tube([at(0.5), at(0.58), at(0.66), at(0.76), at(1)], [11.6, 15.4, 13.6, 16.4, 16], FUR, { sides: 9 })
    m.tube([at(0.49), at(0.53), at(0.57)], [11, 14.6, 12], TAWNY, { sides: 9 })
    for (const [t, side, long, size] of [[0.05, 1, 7, 1.9], [0.2, 0, 13, 2.6], [0.3, 6, 9, 2]]) {
      const [x, y, z] = at(t)
      stone(m, [x + side, y - 5, z + 7], [x + side, y - 5 - long, z + 9], size)
    }
    return
  }
  if (furry) {
    // Sierść rośnie kosmykami w stronę łokcia, a na przegubie został strzęp ubrania.
    m.tube([wrist, at(0.14), at(0.3), at(0.5), at(1)], [6.2, 7.4, 10, 13, 16], skin, { sides: 8 })
    ring(0.12, 0.19, 8.8, cuff)
    for (let i = 0; i < 26; i++) {
      const [turn, along] = [i * 2.4, 0.2 + (i / 26) * 0.5]
      const far = 7 + along * 13
      const out = (more: number): Vec => [Math.cos(turn) * more, Math.sin(turn) * more, 0]
      m.tube([add(at(along), out(far * 0.7)), add(at(along + 0.09), out(far * 1.25)), add(at(along + 0.2), out(far * 1.3))], [3.4, 2.8, 0.2], sleeve, { sides: 4 })
    }
    return
  }
  if (feathered) {
    // Łuskowaty przegub, stalowy karwasz i pióra zachodzące na siebie jak dachówki.
    m.tube([wrist, at(0.1), at(0.2)], [5, 5.4, 6.6], skin, { sides: 8 })
    for (const t of [0.04, 0.1, 0.16]) ring(t, t + 0.02, 6.4, skin)
    m.tube([at(0.17), at(0.36)], [8.4, 11], SILVER, { sides: 9 })
    ring(0.16, 0.19, 9.4, BRASS)
    ring(0.34, 0.37, 11.8, BRASS)
    ring(0.24, 0.28, 10.4, cuff)
    m.tube([at(0.36), at(0.6), at(1)], [10, 13, 15], sleeve, { sides: 8 })
    for (let i = 0; i < 24; i++) {
      const [turn, along] = [i * 2.4, 0.44 + (i / 24) * 0.46]
      const out: Vec = [Math.cos(turn), Math.sin(turn), 0]
      const [root, tip] = [add(at(along + 0.06), out, 9), add(at(along - 0.07), out, 16)]
      const wide: Vec = [-out[1] * 4.4, out[0] * 4.4, 0]
      m.ribbon([root, add(between(root, tip, 0.6), wide), tip], [root, add(between(root, tip, 0.6), wide, -1), tip], i % 4 === 3 ? QUILL : i % 2 ? AZURE : sleeve)
    }
    return
  }
  if (gloved) {
    // Szeroki, skórzany mankiet z przeszyciem, opaska w kolorze gracza i kudły aż po łokieć.
    m.tube([wrist, at(0.08)], [6.4, 8], skin, { sides: 8 })
    m.tube([at(0.06), at(0.2), at(0.4)], [8.2, 11.4, 15], skin, { sides: 9 })
    ring(0.385, 0.415, 15.6, nail)
    ring(0.19, 0.205, 11.8, nail)
    ring(0.25, 0.3, 13.2, cuff)
    m.tube([at(0.4), at(0.6), at(1)], [11.6, 13.4, 15], sleeve, { sides: 8 })
    for (let i = 0; i < 20; i++) {
      const [turn, along] = [i * 2.4, 0.46 + (i / 20) * 0.44]
      const out: Vec = [Math.cos(turn), Math.sin(turn), 0]
      m.tube([add(at(along), out, 11), add(at(along - 0.08), out, 15.6)], [3, 0.3], i % 2 ? WELDER_SKIN.tufts : sleeve, { sides: 4 })
    }
    return
  }
  if (plated) {
    // Rozszerzany mankiet rękawicy, a za nim karwasz z nitami i folgi na łokciu.
    m.tube([wrist, at(0.07)], [6, 7.6], skin, { sides: 8 })
    m.tube([at(0.05), at(0.16), at(0.22)], [7.8, 11.6, 13.4], sleeve, { sides: 9 })
    ring(0.215, 0.24, 13.9, BRASS)
    m.tube([at(0.22), at(0.44), at(0.62)], [10.4, 12, 12.6], sleeve, { sides: 9 })
    ring(0.3, 0.35, 12.4, cuff)
    for (let i = 0; i < 4; i++) m.tube([at(0.58 + i * 0.07), at(0.67 + i * 0.07)], [15 - (i % 2), 13.4], i % 2 ? skin : sleeve, { sides: 9 })
    m.tube([at(0.84), at(1)], [14, 15], skin, { sides: 8 })
    return
  }
  if (patched) {
    // Rękaw jak worek, podszyty ciemnym płótnem, z łatą z drugiego materiału i grubą fastrygą.
    m.tube([wrist, at(0.12)], [6, 6.8], skin, { sides: 7 })
    m.tube([at(0.08), at(0.2)], [12.4, 13.6], GNOME_SKIN.hem, { sides: 9 })
    m.tube([at(0.07), at(0.1)], [10.4, 10.4], PIT_DARK, { sides: 9 })
    m.tube([at(0.19), at(0.36), at(0.54), at(0.72), at(1)], [13.2, 15.6, 14, 17.4, 17], sleeve, { sides: 9 })
    ring(0.27, 0.31, 15.4, cuff)
    const [x, y, z] = at(0.47)
    m.patch([[x - 7, y - 6, z + 15], [x + 5, y - 8, z + 15.6], [x + 7, y + 5, z + 15], [x - 5, y + 7, z + 14.4]], patched)
    for (const [dx, dy] of [[-6, 0], [0, -7], [6, -1], [1, 6]]) m.tube([[x + dx - 1.4, y + dy - 1.2, z + 15.8], [x + dx + 1.4, y + dy + 1.2, z + 15.8]], [0.5], WICK, { sides: 4 })
    return
  }
  // Fałdy: rękaw na przemian zwęża się i nabiera powietrza.
  m.tube([at(0), at(0.12), at(0.24), at(0.36), at(0.5), at(0.64), at(1)], [7.6, 8.8, 9.2, 12, 9.8, 13.8, 13], sleeve, { sides: 8 })
  m.tube([wrist, at(0.06)], [5.4, 6], skin, { sides: 6 })
  m.tube([at(0.02), at(0.15)], [8.8, 11], cuff, { sides: 8 })
  if (!dusted) {
    ring(0.15, 0.18, 11.4, BRASS)
    return
  }
  ring(0.15, 0.18, 11.4, SILVER)
  for (const [t, side, size] of [[0.27, -3, 3.4], [0.4, 5, 4.2], [0.55, -5, 3.8]]) {
    const [x, y, z] = at(t)
    m.patch(Array.from({ length: 6 }, (_, i): Vec => {
      const far = size * (i % 2 ? 0.75 : 1.15)
      return [x + side + Math.sin(i * 1.05) * far, y + Math.cos(i * 1.05) * far, z + 12.6]
    }), PLASTER)
  }
}

/** Otwarta dłoń Czarnej damy albo łapa bestii: zamiast noża ma długie, czarne pazury, a bestia także zakrwawione palce. Zwraca nadgarstek. */
function talons(m: Model, { skin, nail, furry, holes }: Outfit): Vec {
  m.merged(() => {
    m.ball([-1, -3, 0], [7.6, 9, 4.4], skin, 8)
    m.tube([[-1.5, -8, 0], [-3.4, -15, 1.6]], [6.4, 5.2], skin, { sides: 7 })
  })
  const fingers: readonly (readonly [number, number, number])[] = [[-6.6, 17, -0.3], [-2.4, 21, -0.1], [1.8, 20.4, 0.08], [5.6, 16.4, 0.26]]
  for (const [x, long, turn] of fingers) {
    const at = (far: number, z: number): Vec => [x + Math.sin(turn) * far, 3.4 + Math.cos(turn) * far, z]
    m.tube([at(0, 0.6), at(long * 0.5, 4.4), at(long, 2.4)], furry ? [3.8, 3.2, 2.2] : [2.8, 2.4, 1.6], skin, { sides: 6 })
    if (furry) m.tube([at(long * 0.6, 4.4), at(long, 2.5)], [3.2, 2.4], BEAST_SKIN.stained, { sides: 6 })
    m.tube([at(long - 1.4, 2.8), at(long + 4, 1.4), at(long + 9.5, -2.6)], [1.5, 1.1, 0.15], nail, { sides: 5 })
  }
  m.tube([[5, -5, 1], [10.6, 0, 4], [12.6, 6, 4.4]], [3.2, 2.7, 1.8], skin, { sides: 6 })
  m.tube([[12.4, 5, 4.6], [13, 10, 4], [12, 14, 2]], [1.6, 1.1, 0.15], nail, { sides: 5 })
  if (holes.left) pierced(m, [-1, -3, 4.6], [0, 0, 1], 2.6)
  return [-3.4, -15, 1.6]
}

/**
 * Pięść zaciśnięta na czymś, co stoi wzdłuż osi y i ma promień `round`. `way` 1 to prawa
 * ręka, −1 lewa. Zwraca nadgarstek.
 */
function fist(m: Model, { skin, nail, holes, ringed }: Outfit, way: 1 | -1, round: number, middle: number): Vec {
  const on = (x: number, y: number, z: number): Vec => [x * way, middle + y, z]
  m.ball(on(round + 5.4, -0.6, -1.2), [5.8, 9.4, 6.2], skin, 8)
  for (let i = 0; i < 4; i++) {
    const y = 6.4 - i * 4.3
    const long = i === 3 ? 0.86 : 1
    m.tube(
      [on(round + 7, y - 1.4, -0.6), on(round + 4.6, y - 0.6, round + 2.2), on(0.6, y, round + 3), on(-round * long - 1.4, y - 0.4, round * 0.7), on(-round * long - 0.6, y - 0.5, -round * 0.5)],
      [2.7, 2.9, 2.6, 2.3, 1.7],
      skin,
      { sides: 6 },
    )
  }
  // Kciuk leży na wierzchu, na ukos przez palce.
  m.tube([on(round + 8, 1.4, 3), on(round + 5, 8, round + 2.8), on(1.4, 12, round + 2.4), on(-1.6, 13.2, round + 1.6)], [3.5, 3.3, 2.7, 1.8], skin, { sides: 6 })
  if (ringed) m.tube([on(0.4, 2.1 - 2.3, round + 3), on(2.8, 2.1 - 2.5, round + 2.8)], [3.5], BRASS, { sides: 7 })
  m.patch([on(0.8, 10.9, round + 4.9), on(-2, 11.9, round + 4), on(-2, 14, round + 3.7), on(0.6, 13.6, round + 4.6)], nail)
  const wrist = on(round + 8.6, -9, 3)
  m.tube([on(round + 5.4, -4, 0), wrist], [6.6, 5.6], skin, { sides: 7 })
  if (way > 0 ? holes.right : holes.left) pierced(m, on(round + 4.4, -2.6, round + 5.6), [0.35 * way, 0, 1], 2.6)
  return wrist
}

/** Świeca z zaciekami i roztopionym woskiem pod knotem. */
function candle(m: Model): void {
  m.loft([{ y: 2, rx: 4.2, rz: 4.2 }, { y: 31, rx: 4.2, rz: 4.2 }, { y: 37.4, rx: 4.5, rz: 4.5 }, { y: 38.8, rx: 3.9, rz: 3.9 }], 8, WAX)
  m.merged(() => {
    for (const [angle, end, thick] of [[-0.9, 27, 1.2], [0.15, 33.4, 1], [0.8, 30, 1.3], [-0.35, 35, 0.9]]) {
      const [x, z] = [Math.sin(angle) * 4.3, Math.cos(angle) * 4.3]
      m.tube([[x, 38, z], [x, end + 2, z], [x * 1.05, end, z * 1.05]], [thick * 0.8, thick, thick * 1.15], WAX, { sides: 5 })
    }
  })
  m.loft([{ y: 38.6, rx: 3, rz: 3 }, { y: 39.2, rx: 2.8, rz: 2.8 }], 8, MOLTEN)
  m.tube([[0, 38.8, 0], [0.3, 42, 0]], [0.55], WICK, { sides: 4 })
}

type Screen = Surface & { width: number; height: number }

/** Prawa dłoń ze świecą; płomień rysuje się osobno, w punkcie (0.2, 40.4). */
export const drawCandleHand = (buffer: Screen, options: BrushOptions, outfit: Outfit): void =>
  drawCloseUp(buffer, { sun: [-0.3, 0.72, 0.62], ...options }, buffer, (m) => {
    candle(m)
    if (outfit.shining) {
      // Kamień światła uwiązany do świecy zwisa przed palcami.
      m.tube([[0, 27.4, 0], [0, 28.6, 0]], [4.9], LEATHER_CORD, { sides: 8 })
      stone(m, [-4.4, 28, 2.6], [-8.4, 18.6, 9], 2.4)
    }
    const wrist = fist(m, outfit, 1, 4.2, 14)
    forearm(m, outfit, wrist, [40, -52, 46])
  })

/** Prawa rękawica ze spawarką zamiast świecy; łuk pali się w punkcie (12, 53). */
export const drawTorchHand = (buffer: Screen, options: BrushOptions, outfit: Outfit): void =>
  drawCloseUp(buffer, { sun: [-0.3, 0.72, 0.62], ...options }, buffer, (m) => {
    m.within([0, 14, 0], [-0.2, 0.5, 0.34], () => HELD.torch(m))
    m.tube([[3, 0, 0], [8, -18, 8], [4, -44, 20], [14, -74, 34]], [2.2], WICK, { sides: 6 })
    forearm(m, outfit, fist(m, outfit, 1, 3.6, 14), [40, -52, 46])
  })

/** O tyle ostrze pochyla się w głąb i obraca wokół siebie, żeby było widać obie płaszczyzny. */
export const LEAN = -0.42
const TWIST = 0.4

/** Punkt ostrza odległy o `far` od środka pięści, gdy nadgarstek jest obrócony o `turn`. */
export const bladePoint = (turn: number, far: number, lean = LEAN): Vec => [-Math.sin(turn) * Math.cos(lean) * far, Math.cos(turn) * Math.cos(lean) * far, Math.sin(lean) * far]

/**
 * Lewa pięść z bronią; punkt (0, 0) to jej środek. `turn` obraca nadgarstek z ostrzem,
 * a łokieć podąża za nim tylko trochę.
 */
export function drawWeaponHand(buffer: Screen, options: BrushOptions, outfit: Outfit, blade: Blade, lean = LEAN): void {
  const { turn = 0 } = options
  drawCloseUp(buffer, options, buffer, (m) => {
    let wrist: Vec = [0, 0, 0]
    m.within([0, 0, 0], [0, 0, turn], () => {
      if (blade === 'claws') {
        wrist = talons(m, outfit)
        return
      }
      m.within([0, 0, 0], [lean, TWIST, 0], () => HELD[blade](m))
      wrist = fist(m, outfit, -1, 2.6, 0)
    })
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    const spun: Vec = [wrist[0] * cos - wrist[1] * sin, wrist[0] * sin + wrist[1] * cos, wrist[2]]
    const swing = Math.max(-0.75, turn * 0.42 - 0.12)
    forearm(m, outfit, spun, [-20 * Math.cos(swing) + 68 * Math.sin(swing), -20 * Math.sin(swing) - 68 * Math.cos(swing), 46])
  })
}

/** Lewa pięść Łowcy na gałce laski; punkt (0, 0) to jej środek. `turn` pochyla laskę. */
export const drawCaneHand = (buffer: Screen, options: BrushOptions, outfit: Outfit): void =>
  drawCloseUp(buffer, options, buffer, (m) => {
    m.within([0, 0, 0], [0.5, 0, options.turn ?? 0], () => cane(m, 150, 2.5))
    forearm(m, outfit, fist(m, outfit, -1, 2.6, 2), [-58, -46, 52])
  })

/**
 * Lewa ręka wysunięta z dołu po lewej. Punkt (0, 0) to miejsce, w którym stykają
 * się palce. `grip` 0 – palce rozwarte, 1 – zaciśnięte. `held` lepi przedmiot między
 * kciukiem a palcami.
 */
export function drawFreeHand(buffer: Screen, options: BrushOptions, outfit: Outfit, grip: number, held?: (m: Model) => void): void {
  const { skin, nail, holes } = outfit
  const spread = 1 - grip
  drawCloseUp(buffer, { sun: [0.5, 0.56, 0.66], ...options }, buffer, (m) => {
    const wrist: Vec = [-24, -27, 2]
    forearm(m, outfit, wrist, [-66, -86, 48])
    m.tube([wrist, [-17, -19, 0]], [5.8, 7.4], skin, { sides: 7 })
    m.ball([-14.5, -17.5, -0.4], [8.6, 8.4, 5.4], skin, 8)
    if (holes.left) pierced(m, [-14.5, -17.5, 5.2], [0, 0, 1], 2.5)
    // Kciuk jest pod przedmiotem, reszta palców na nim.
    const thumb: Vec = [-1.8 - spread * 5, 0.8 + spread * 3, -2.4]
    m.tube([[-18, -13, 0], [-11 - spread * 3, -4 + spread, -2.4], thumb], [3.6, 3, 2], skin, { sides: 6 })
    if (held) held(m)
    const fingers: readonly (readonly [number, number, number, number])[] = [
      [-9, -12, 1.5, -1],
      [-7.4, -15.8, 4, -4.8],
      [-7.6, -19.6, 4, -9.4],
      [-9, -23, 1.5, -13.8],
    ]
    fingers.forEach(([x, y, toX, toY], i) => {
      const base: Vec = [x, y, 1.4]
      const tip: Vec = [toX + spread * (5 - i * 0.6), toY + spread * (3.5 - i * 1.6), 2.6]
      const knuckle = jointOf(base, tip, 8.2, 7.4, [0.25, 0.1, 1])
      m.tube([base, knuckle, tip], [3, 2.7, 1.9], skin, { sides: 6 })
      const along = between(knuckle, tip, 0.72)
      m.patch([add(along, [-0.9, 0.9, 2.3]), add(along, [1, 1.1, 2.1]), add(tip, [1.1, 0.5, 1.7]), add(tip, [-0.7, 0.9, 1.9])], nail)
    })
  })
}

/** Pół długości gwoździa do egzorcyzmu, w jednostkach rysunku. */
const NAIL = { long: 34, thick: 2 } as const

/**
 * Egzorcyzm: otwarta prawa dłoń, a w nią lewa pięść wbija gwóźdź. Punkt (0, 0) to środek dłoni.
 * `drive` 0–1 mówi, jak głęboko wszedł, `wound` – jak daleko odsunięta jest pięść, a `clench` – jak ból zgina palce.
 */
export function drawNailing(buffer: Screen, options: BrushOptions, outfit: Outfit, { drive, wound, clench, through }: { drive: number; wound: number; clench: number; through: boolean }): void {
  const { skin, nail, holes } = outfit
  drawCloseUp(buffer, { sun: [-0.3, 0.72, 0.62], ...options }, buffer, (m) => {
    // Dłoń stoi bokiem, więc widać, jak ostrze wychodzi po drugiej stronie.
    const turned: Vec = [-0.12, -0.95, 0.06]
    let axis: Vec = [0, 0, 1]
    let wrist: Vec = [0, 0, 0]
    m.within([0, 0, 0], turned, () => {
      axis = m.at([0, 0, 1])
      wrist = m.at([1, -18, 0])
      m.merged(() => {
        m.ball([0, 0, 0], [9.6, 11, 4.4], skin, 9)
        m.tube([[0.4, -7, 0], [1, -18, 0]], [8, 5.8], skin, { sides: 8 })
      })
      for (const [x, long, lean] of [[-6.8, 14, -0.16], [-2.3, 18, -0.05], [2.3, 18.4, 0.05], [6.6, 15, 0.16]]) {
        const bend = 0.25 + clench * 0.9
        const at = (far: number, z: number): Vec => [x + Math.sin(lean) * far, 8 + far, z]
        m.tube([at(0, 0), at(long * 0.5, 1 + bend * 3), at(long * (1 - bend * 0.2), 2 + bend * 9)], [3.3, 2.9, 2.1], skin, { sides: 6 })
        m.patch([at(long * 0.9 - bend * 3, bend * 6.4), add(at(long * 0.9 - bend * 3, bend * 6.4), [2, 0, 0]), add(at(long - bend * 3, bend * 8), [2, 0, -0.4]), at(long - bend * 3, bend * 8)], nail)
      }
      m.tube([[7, -5, 1], [13.4, 0, 4 + clench * 2], [14.6, 7, 7 + clench * 4]], [4, 3.2, 2.2], skin, { sides: 6 })
      const depth = through ? drive * 21 : drive * 3.4
      if (drive > 0.05) pierced(m, [0, 0, 4.6], [0, 0, 1], 1.3 + drive * (through ? 1.5 : 0.3))
      if (through && drive > 0.6) pierced(m, [0, 0, -4.6], [0, 0, -1], 2.6)
      m.along([0, 0, 4.4 - depth], [0, 0, 1], [0, 1, 0], () => ironNail(m, NAIL.long, NAIL.thick))
      axis = add(axis, [0, 0, 0])
    })
    forearm(m, { ...outfit, holes }, wrist, [30, -86, 40])
    // Pięść trzyma gwóźdź tuż pod łebkiem.
    const depth = through ? drive * 21 : drive * 3.4
    const far = Math.max(12, 4.4 - depth + NAIL.long - 7) + wound * 12
    const at: Vec = [axis[0] * far, axis[1] * far, axis[2] * far]
    let other: Vec = at
    // Kciuk jest od strony dłoni, a nadgarstek za łebkiem gwoździa.
    m.along(at, [-axis[0], -axis[1], -axis[2]], [0.1, 0.4, 0.9], () => {
      other = m.at(fist(m, outfit, -1, NAIL.thick, 0))
    })
    forearm(m, outfit, other, [-112, -8, 40])
  })
}

/** Fałdy materiału: miękki cień, a obok niego jaśniejszy grzbiet. Każda to [x1, y1, x2, y2, grubość]. */
function drawFolds(b: Brush, { cloth }: Outfit, folds: readonly (readonly [number, number, number, number, number])[]): void {
  const shade: Ink = { ramp: [cloth[0], cloth[1]], alpha: 0.42 }
  const ridge: Ink = { ramp: [cloth[7], cloth[8]], alpha: 0.3 }
  for (const [ax, ay, bx, by, wide] of folds) {
    const long = Math.hypot(bx - ax, by - ay) || 1
    const nx = ((ay - by) / long) * wide * 1.3
    const ny = ((bx - ax) / long) * wide * 1.3
    b.line(ax + nx, ay + ny, bx + nx, by + ny, wide * 0.8, 0.2, ridge, 0.9)
    b.line(ax, ay, bx, by, wide, 0.25, shade, 0.9)
  }
}

/** Miejsce kieszeni na rysunku ubrania: tu celuje dłoń. */
export const POCKET = { x: -8, y: 27 }

/**
 * Skrawek własnego ubrania przy biodrze, widziany kątem oka: tylko tyle, ile
 * trzeba, żeby zobaczyć kieszeń. Punkt (0, 0) leży na dolnej krawędzi ekranu.
 */
export function drawCoat(buffer: Surface, options: BrushOptions, outfit: Outfit): void {
  const b = new Brush(buffer, { sun: [0.6, 0.45, 0.66], ...options })
  const cloth = clothOf(outfit, 1.5)
  const seam: Ink = { ramp: [outfit.cloth[0]], alpha: 0.8 }
  // Druga poła chowa się pod pierwszą, więc widać tylko jej skraj.
  b.poly([[14, -20], [70, -20], [66, 14], [54, 30], [34, 39], [12, 42]], cloth, 0.6, -0.16)
  drawFolds(b, outfit, [[34, 36, 44, 4, 1.7], [50, 28, 60, 0, 1.6]])
  b.poly([[-76, -20], [27, -20], [24, 12], [17, 43], [-6, 46], [-34, 42], [-56, 30], [-70, 12]], cloth, 0.6, 0.04)
  drawFolds(b, outfit, [[-50, 30, -44, 0, 2], [-36, 40, -33, 12, 1.7], [-62, 18, -58, -4, 1.7], [12, 40, 14, 8, 1.6], [0, 45, 2, 32, 1.3]])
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
export function drawPocket(buffer: Surface, options: BrushOptions, outfit: Outfit): void {
  const b = new Brush(buffer, { sun: [0.6, 0.45, 0.66], ...options })
  const cloth = clothOf(outfit, 1.5)
  b.poly([[-26, 27], [9, 23], [8, 5], [2, 1], [-20, 3], [-25, 8]], cloth, 0.4, 0.1)
  drawFolds(b, outfit, [[-19, 23, -17, 8, 1.1], [2, 21, 0, 7, 1.1]])
  b.line(-26, 27, 9, 23, 1.7, 1.7, { ...cloth, streak: undefined }, 0.3)
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    b.line(-23.6 + t * 29.4, 23 - t * 3.3, -21.6 + t * 29.4, 22.7 - t * 3.3, 0.32, 0.32, { ramp: [outfit.cloth[8]] }, 0.1)
  }
  b.ellipse(-8, 16, 1.7, 1.7, GOLD, 0.2)
}

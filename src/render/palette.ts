// Paleta DB32 – ta sama, z której korzysta obrazek wzorcowy.
export const HEX = {
  black: '#000000',
  night: '#222034',
  green: '#6abe30',
  greenLight: '#99e550',
  greenDark: '#4b692f',
  moss: '#323c39',
  brown: '#663931',
  brownLight: '#8f563b',
  brownDark: '#45283c',
  tan: '#d9a066',
  skin: '#eec39a',
  yellow: '#fbf236',
  orange: '#df7126',
  gold: '#8a6f30',
  white: '#ffffff',
  pale: '#cbdbfc',
  steel: '#9badb7',
  grey: '#847e87',
  greyMid: '#696a6a',
  greyDark: '#595652',
  red: '#ac3232',
  rose: '#d95763',
  pink: '#d77bba',
  blue: '#5b6ee1',
  blueLight: '#639bff',
  navy: '#3f3f74',
  purple: '#76428a',
  teal: '#34bd98',
} as const

export type ColorName = keyof typeof HEX

/** Kolor w zapisie, jakiego używa pamięć obrazu (bajty: czerwony, zielony, niebieski, krycie). */
export type Color = number

/** Kolor z zapisu szesnastkowego, np. '#6abe30'. */
export function pack(hex: string): Color {
  const value = parseInt(hex.slice(1), 16)
  const r = value >> 16
  const g = (value >> 8) & 255
  const b = value & 255
  return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0
}

export const C = Object.fromEntries(Object.entries(HEX).map(([name, hex]) => [name, pack(hex)])) as Record<
  ColorName,
  Color
>

/** Płynne przejście przez podane kolory (szesnastkowo) w `steps` odcieniach: od cienia do światła. */
export function tones(steps: number, ...hexes: string[]): readonly Color[] {
  const rgb = hexes.map((hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16)))
  return Array.from({ length: steps }, (_, i) => {
    const at = (i / (steps - 1)) * (rgb.length - 1)
    const from = Math.min(rgb.length - 2, Math.floor(at))
    const [r, g, b] = rgb[from].map((v, k) => Math.round(v + (rgb[from + 1][k] - v) * (at - from)))
    return ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0
  })
}

/** Kolor przygaszony słabym światłem: ciemnieje i odrobinę sinieje. */
export function dim(color: Color, light: number): Color {
  if (light >= 1) return color
  const l = Math.max(0, light)
  const k = l * (0.55 + 0.45 * l)
  const r = (color & 255) * k * (0.86 + 0.14 * l)
  const g = ((color >> 8) & 255) * k * (0.9 + 0.1 * l)
  const b = ((color >> 16) & 255) * k + 7 * (1 - l)
  return ((color & 0xff000000) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0
}

/** Ten sam kolor, ale przejrzysty: 0 – niewidoczny, 1 – kryjący. */
export const sheer = (color: Color, alpha: number): Color =>
  ((color & 0xffffff) | (Math.round(Math.max(0, Math.min(1, alpha)) * 255) << 24)) >>> 0

/** Nakłada przejrzysty kolor na to, co już jest pod spodem. */
export function blend(under: Color, over: Color): Color {
  const a = (over >>> 24) / 255
  const base = ((under >>> 24) / 255) * (1 - a)
  const sum = a + base
  if (sum <= 0) return 0
  const mix = (shift: number) => Math.round((((over >>> shift) & 255) * a + ((under >>> shift) & 255) * base) / sum)
  return ((Math.round(sum * 255) << 24) | (mix(16) << 16) | (mix(8) << 8) | mix(0)) >>> 0
}

export interface PlayerLook {
  name: string
  hex: string
  light: Color
  main: Color
  dark: Color
  /** Materiał płaszcza: od głębokiego cienia fałd do światła. */
  cloth: readonly Color[]
}

/** Kolory graczy: niebieski, różowy, zielony, żółty, pomarańczowy, turkusowy, czerwony i biały. Ten sam kolor mają płaszcz, znaczek na mapie, sznur worka i imię. */
export const PLAYER_LOOKS: readonly PlayerLook[] = [
  { name: 'Gracz 1', hex: HEX.blueLight, light: C.blueLight, main: C.blue, dark: C.navy, cloth: tones(9, '#14142b', '#2a2c58', '#3f4a94', '#5b6ee1', '#86a8ff') },
  { name: 'Gracz 2', hex: HEX.pink, light: C.pink, main: C.rose, dark: C.purple, cloth: tones(9, '#260f22', '#54243f', '#8f3551', '#d95763', '#f29aa6') },
  { name: 'Gracz 3', hex: HEX.greenLight, light: C.greenLight, main: C.green, dark: C.greenDark, cloth: tones(9, '#0c1a10', '#1f3d1c', '#37702a', '#58a83a', '#a5e66a') },
  { name: 'Gracz 4', hex: HEX.yellow, light: C.yellow, main: pack('#e0a92c'), dark: C.gold, cloth: tones(9, '#241705', '#573c10', '#94691a', '#d9a62c', '#ffe573') },
  { name: 'Gracz 5', hex: '#ff9a4d', light: pack('#ff9a4d'), main: pack('#d4601f'), dark: pack('#7a2f14'), cloth: tones(9, '#260d05', '#5a2210', '#98401a', '#dd6a28', '#ffb27a') },
  { name: 'Gracz 6', hex: '#5fe3d6', light: pack('#5fe3d6'), main: pack('#27a79d'), dark: pack('#175a5c'), cloth: tones(9, '#05201f', '#0f4341', '#1b7570', '#2fb3a8', '#90f2e6') },
  { name: 'Gracz 7', hex: '#ff5a4a', light: pack('#ff5a4a'), main: pack('#c42a2a'), dark: pack('#651420'), cloth: tones(9, '#22040a', '#4f0d16', '#8c1a20', '#c93030', '#ff8a78') },
  { name: 'Gracz 8', hex: '#e8ecf4', light: pack('#e8ecf4'), main: pack('#a4adc0'), dark: pack('#565e74'), cloth: tones(9, '#12141c', '#333846', '#646c80', '#a2abbe', '#f0f4fc') },
]

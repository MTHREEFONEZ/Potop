// Paleta DB32 – ta sama, z której korzysta obrazek wzorcowy.
export const HEX = {
  black: '#000000',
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
} as const

export type ColorName = keyof typeof HEX

/** Kolor w zapisie, jakiego używa pamięć obrazu (bajty: czerwony, zielony, niebieski, krycie). */
export type Color = number

function pack(hex: string): Color {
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

export interface PlayerLook {
  name: string
  hex: string
  light: Color
  main: Color
  dark: Color
}

export const PLAYER_LOOKS: readonly [PlayerLook, PlayerLook] = [
  { name: 'Gracz 1', hex: HEX.blueLight, light: C.blueLight, main: C.blue, dark: C.navy },
  { name: 'Gracz 2', hex: HEX.pink, light: C.pink, main: C.rose, dark: C.purple },
]

import { type Vec } from './model.ts'

// Ruchy wspólne dla wszystkich potworów: chód, pochylenie i kręcenie głową.

export const SIDES = [-1, 1] as const

export const mix = (a: number, b: number, t: number): number => a + (b - a) * t
/** Łuk od 0 przez 1 z powrotem do 0. */
export const arc = (t: number): number => Math.sin(Math.max(0, Math.min(1, t)) * Math.PI)

/** Rytm skakania ogłuszonego potwora: od −1 (stoi na lewej nodze) do 1 (na prawej). */
export const hopAt = (time: number): number => Math.sin(time * 6.4)
/** O ile jednostek ogłuszony podnosi stopę po stronie `side`. */
export const footLift = (side: number, dizzy: number, time: number): number => Math.max(0, -side * hopAt(time)) * dizzy * 5
/** Głowa ogłuszonego zatacza kółka; `rest` to jej zwykłe ustawienie. */
export const reeling = ([pitch, yaw, roll]: Vec, dizzy: number, time: number): Vec => [pitch + Math.sin(time * 5) * 0.2 * dizzy, yaw, roll + Math.cos(time * 5) * 0.34 * dizzy]
/** Pochylenie tułowia: przy zamachu do tyłu, przy ciosie do przodu. */
export const leanOf = (swipe: number): number => (swipe < 0.5 ? -0.24 * swipe : mix(-0.12, 0.34, swipe * 2 - 1))

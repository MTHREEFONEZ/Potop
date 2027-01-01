import { drawCloseUp } from './closeup.ts'
import { drawBurst } from './effects.ts'
import { add, between, dye, dyeOf, glow, type Dye, type Model, type Vec } from './model.ts'
import { sheer, tones, type Color, type PlayerLook } from './palette.ts'
import { flightWing } from './papug.ts'
import { hash2, type PixelBuffer } from './spray.ts'

// Gracz zamieniony w nietoperza: lecimy tuż za nim, więc widać go od tyłu.

const PELT = dye('#b08a86', '#6d4a50', '#38222c')
const BONE = dye('#c9a099', '#87595c', '#432834')
const WEB = dye('#c2555a', '#82333f', '#431a28')
const EAR = dye('#e08a84', '#9c4a50', '#4c2230')
const VEIN = glow('#ff5a45')

export const SMOKE = tones(5, '#1c0c14', '#4a1424', '#8c1a2c', '#d9434d', '#ffb0a0')

/** Patrzymy na nietoperza trochę z góry, więc widać całe skrzydła, a nie sam ich kant. */
const PITCH = 0.62

const mix = (a: number, b: number, t: number): number => a + (b - a) * t

export interface BatPose {
  /** Skrzydła: −1 na dole, 1 w górze. */
  flap: number
  /** Przechył w zakręcie, w radianach. */
  bank: number
}

/** Skrzydło na trzech palcach, z poszarpanym brzegiem. */
function wing(m: Model, side: number, flap: number): void {
  const lift = flap * 0.95
  /** Barki ruszają się pierwsze, a końce skrzydeł spóźniają się za nimi. */
  const at = (out: number, back: number, lag: number): Vec => [side * (2.4 + Math.cos(lift * lag) * out), 1 + Math.sin(lift * lag) * out, back]
  const elbow = at(8, -2.5, 0.8)
  const wrist = at(15, -4.5, 1.1)
  const tips = [at(29, 0, 0.85), at(25, 8, 0.8), at(16, 11, 0.75)]
  const rump: Vec = [side * 1.6, 0, 8]
  m.tube([[side * 2, 1, 0], elbow, wrist], [1.3, 1, 0.8], BONE, { sides: 5 })
  for (const tip of tips) m.tube([wrist, tip], [0.7, 0.2], BONE, { sides: 4 })
  const web = (hub: Vec, a: Vec, b: Vec, seed: number) => {
    const edge = [0, 0.25, 0.5, 0.75, 1].map((t, i) => between(between(a, b, t), hub, i % 4 === 0 ? 0 : 0.2 + hash2(i, seed) * 0.16))
    for (let i = 0; i < 4; i++) m.patch([hub, edge[i], edge[i + 1]], WEB)
  }
  web(wrist, tips[0], tips[1], 21)
  web(wrist, tips[1], tips[2], 22)
  web(elbow, tips[2], rump, 23)
  m.patch([wrist, tips[2], elbow], WEB)
  m.patch([elbow, rump, [side * 2, 1, 0]], WEB)
  m.tube([[side * 3, 1.2, 0.6], add(elbow, [0, 0.8, 0.8]), add(wrist, [0, 0.7, 0.8])], [0.5, 0.45, 0.2], VEIN, { sides: 3 })
}

/** Nietoperz w pikselach ekranu; (`x`, `y`) to środek ciała, a futerko na karku ma kolor gracza. */
export function drawBat(front: PixelBuffer, x: number, y: number, scale: number, look: PlayerLook, { flap, bank }: BatPose, light: number): void {
  const collar: Dye = dyeOf([look.light, look.main, look.dark])
  drawCloseUp(front, { x, y, scale, seed: 5, light }, null, (m) =>
    m.within([0, -flap * 1.6, 0], [PITCH, 0, -bank], () => {
      for (const side of [-1, 1]) {
        wing(m, side, flap)
        m.tube([[side * 1.9, 3.6, -6], [side * 3, 7, -6], [side * 3.6, 10.6, -5.6]], [[1.5, 0.8], [1.9, 0.7], [0.15, 0.15]], EAR, { sides: 5 })
        m.tube([[side * 1.2, -1.6, 7], [side * 1.8, -3.4, 10]], [0.8, 0.3], BONE, { sides: 4 })
      }
      m.tube([[0, 0.6, -5], [0, 0.4, 0], [0, -0.6, 6], [0, -1.2, 9]], [3, 4.2, 3.2, 0.6], PELT, { sides: 8 })
      m.ball([0, 2.4, -6.4], [3.3, 3.1, 3.2], PELT, 8)
      m.tube([[0, 1.5, -4], [0, 1.2, -2], [0, 1, -0.4]], [3.7, 4.8, 4.4], collar, { sides: 8 })
      for (const turn of [-1.2, -0.4, 0.4, 1.2]) m.tube([[Math.sin(turn) * 3.4, 1 + Math.cos(turn) * 3.2, 0], [Math.sin(turn) * 4, 1 + Math.cos(turn) * 4.2, 4]], [1.6, 0.1], PELT, { sides: 4 })
    }),
  )
}

/** Własne skrzydła widziane oczami nietoperza albo Papuga (`feathered`): po bokach ekranu, bez ciała; `shown` od 0 do 1 wsuwa je z dołu. */
export function drawOwnWings(front: PixelBuffer, { flap, bank }: BatPose, shown: number, feathered = false): void {
  const { width, height } = front
  const scale = width / 54
  drawCloseUp(front, { x: width / 2, y: height * (0.96 + 0.5 * (1 - shown)), scale, seed: 5, light: 1 }, null, (m) =>
    m.within([0, 0, 0], [PITCH, 0, -bank], () => {
      for (const side of [-1, 1] as const) (feathered ? flightWing : wing)(m, side, flap)
    }),
  )
}

/** Kłąb czerwonego dymu, w którym gracz zmienia postać; `t` od 0 do 1. */
export function drawMorph(front: PixelBuffer, x: number, y: number, t: number, scale: number): void {
  for (const [seed, late] of [[131, 0], [137, 0.12]] as const) {
    drawBurst(front, x, y, t - late, seed, { count: 190, reach: front.height * 0.62, fall: front.height * -0.14, colors: SMOKE, size: scale * 5 })
  }
}

/** Smugi pędu rozbiegające się od środka ekranu; `power` od 0 do 1. */
export function drawRush(front: PixelBuffer, time: number, power: number, scale: number, colors: readonly Color[] = SMOKE): void {
  const { width, height } = front
  const far = Math.hypot(width, height) / 2
  for (let i = 0; i < 44; i++) {
    const cycle = time * (1.8 + hash2(i, 141) * 1.4) + hash2(i, 142)
    const age = cycle - Math.floor(cycle)
    const angle = (hash2(i, 143 + Math.floor(cycle)) + i) * 2.4
    const from = mix(0.42, 1.1, age) * far
    const long = (10 + age * 46) * scale
    const color = sheer(colors[2 + (i % 3)], power * (0.2 + age * 0.45))
    for (let step = 0; step < long; step++) {
      const reach = from + step
      front.set(Math.round(width / 2 + Math.cos(angle) * reach), Math.round(height / 2 + Math.sin(angle) * reach), color)
    }
  }
}

import { dye, flat, type Model, type Vec } from './model.ts'

// Broń i drobiazgi trzymane w rękach. Rękojeść jest w punkcie (0, 0, 0), a ostrze idzie w górę osi y.

const STEEL = dye('#ffffff', '#c3d2dd', '#76889b')
const RUSTY = dye('#d8cdb8', '#94877a', '#574a48')
const IRON = dye('#a9b0bd', '#6a6d7c', '#3b3b4c')
const GOLD = dye('#ffe58a', '#dba425', '#8a5a1c')
const HIDE = dye('#a86a4c', '#74443a', '#432630')
const WOOD = dye('#b57b48', '#7d4e30', '#4a2c26')
const SLIT = flat('#2b2436')

/** Szabla: zakrzywiona głownia, jelec i kabłąk osłaniający dłoń. */
export function sabre(m: Model): void {
  m.tube([[0, 3, 0], [0.4, 15, 0], [2.2, 27, 0], [5.4, 38, 0]], [[1.5, 0.5], [1.7, 0.5], [1.7, 0.45], [0.2, 0.2]], STEEL, { sides: 4 })
  m.tube([[-4, 3, 0], [4, 3.4, 0]], [[0.9, 0.9]], GOLD, { sides: 4 })
  m.tube([[4, 3.4, 0], [4.6, -1, 0], [2, -5, 0]], [0.6], GOLD, { sides: 4 })
  m.tube([[0, 3, 0], [0, -5.4, 0]], [1.2], HIDE, { sides: 5 })
}

/** Stary, prosty miecz szkieleta. */
export function broadsword(m: Model): void {
  m.tube([[0, 5, 0], [0, 38, 0], [0, 46, 0]], [[2.7, 0.7], [2.2, 0.6], [0.2, 0.2]], RUSTY, { sides: 4 })
  m.ribbon([[-0.6, 6, 0.8], [-0.4, 30, 0.7]], [[0.6, 6, 0.8], [0.4, 30, 0.7]], SLIT)
  m.tube([[-7.6, 5, 0], [7.6, 5, 0]], [1.3], IRON, { sides: 4 })
  m.tube([[0, 5, 0], [0, -6, 0]], [1.3], HIDE, { sides: 5 })
  m.ball([0, -7.4, 0], [2, 2, 2], GOLD, 5)
}

/** Topór na długim drzewcu: z jednej strony szeroki półksiężyc, z drugiej kolec. */
export function battleAxe(m: Model): void {
  m.tube([[0, -28, 0], [0, 40, 0]], [1.5], WOOD, { sides: 5 })
  for (const y of [-6, -2.4, 1.2]) m.tube([[0, y, 0], [0, y + 1.6, 0]], [1.9], HIDE, { sides: 5 })
  m.box([0, 32, 0], [4.4, 12, 4], IRON)
  m.merged(() => {
    m.tube([[-1.6, 32, 0], [-8, 32, 0]], [[4.4, 1.6], [7, 1]], IRON, { sides: 4 })
    m.tube([[-8, 32, 0], [-12.4, 32, 0]], [[7.4, 1], [12, 0.2]], IRON, { sides: 4 })
  })
  m.ribbon([[-9.8, 21.6, 0.7], [-12.2, 26, 0.5], [-13.2, 32, 0.4], [-12.2, 38, 0.5], [-9.8, 42.4, 0.7]], [[-9.6, 22.6, 0.9], [-10, 27, 0.9], [-10.4, 32, 0.9], [-10, 37, 0.9], [-9.6, 41.4, 0.9]], STEEL)
  m.tube([[1.6, 32, 0], [9.4, 33, 0]], [2.2, 0.2], IRON, { sides: 4 })
  m.tube([[0, 38, 0], [0, 45, 0]], [1.6, 0.2], IRON, { sides: 4 })
}

export function dagger(m: Model): void {
  m.tube([[0, 2.6, 0], [0, 14, 0], [0, 20, 0]], [[2, 0.6], [1.5, 0.5], [0.2, 0.2]], STEEL, { sides: 4 })
  m.tube([[-3.6, 2.4, 0], [3.6, 2.4, 0]], [0.9], GOLD, { sides: 4 })
  m.tube([[0, 2.4, 0], [0, -4, 0]], [1.1], HIDE, { sides: 5 })
}

/** Pęk kluczy: ciężkie kółko, a z niego zwisają klucze. Oś y idzie przeciwnie do ich ciężaru. */
export function keyRing(m: Model): void {
  const around = Array.from({ length: 8 }, (_, i): Vec => [Math.sin(i * 0.785) * 6, -6 + Math.cos(i * 0.785) * 6, 0])
  m.tube(around, [1.1], IRON, { sides: 4, closed: true, front: [0, 0, 1] })
  for (const [i, turn] of [-0.62, -0.2, 0.24, 0.66].entries()) {
    const long = 12 + (i % 2) * 3
    m.within([Math.sin(turn) * 6, -6 - Math.cos(turn) * 6, (i % 2 ? 1 : -1) * 0.8], [0.1 - i * 0.12, i * 0.9, turn], () => {
      m.merged(() => {
        m.tube([[0, 0.6, 0], [0, -long, 0]], [1], GOLD, { sides: 4 })
        m.box([1.9, -long + 1, 0], [3.4, 1.8, 1.2], GOLD)
        m.box([1.6, -long + 4.4, 0], [2.8, 1.6, 1.2], GOLD)
      })
      m.ball([0, -1, 0], [2.2, 2.4, 1.1], GOLD, 5)
    })
  }
}

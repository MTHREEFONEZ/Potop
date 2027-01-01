import { accentOf, arm, band, blade, candleIn, cutAt, FIGURE_FLAME, fist, handOf, INK, SIDES } from './body.ts'
import type { Posed } from './figures.ts'
import { add, between, dye, flat, glow, jointOf, onFront, type Dye, type Model, type Ring, type Vec } from './model.ts'
import { hash2 } from './spray.ts'

// Łowca Bestii: olbrzym w płaszczu do kostek i to, co z niego wychodzi – wilcze stado zrośnięte w jedno ciało.

const COAT = dye('#56535f', '#34323c', '#1c1a23')
const LAPEL = dye('#777380', '#4b4854', '#282631')
const LINING = dye('#34313b', '#1f1d26', '#121018')
const SHIRT = dye('#3b3742', '#25222c', '#151219')
const BOOT = dye('#96897a', '#655a50', '#382f2b')
const SKIN = dye('#eab892', '#bd8461', '#7a4a3a')
const BLACK_HAIR = dye('#33303f', '#15131b', '#08070b')
const HAIR_SHEEN = dye('#57546a', '#24212d', '#0f0d14')
const IRON = dye('#e4e8ee', '#8f97a5', '#4a4f5e')
const STRAP = dye('#8a5c40', '#573828', '#301e18')
const EYE_WHITE = flat('#e9dfd0')
const GORE = flat('#a3121f')
const GORE_DARK = flat('#4a0711')
const HOLLOW = flat('#08040a')
const AMBER = glow('#ffc52e')
const EMBER = glow('#fff3b0')

const FUR = dye('#77604f', '#443630', '#211a1c')
const HIDE = dye('#5e5660', '#332d38', '#19151d')
const MANE = dye('#a8764a', '#6d4a30', '#38261d')
const MANE_DARK = dye('#7a5538', '#4a3225', '#271a17')
const RUST = dye('#c88a4c', '#8b5a30', '#4a2e1f')
const MUZZLE = dye('#8b8088', '#534a55', '#2a242d')
const PLATE = dye('#eef3f4', '#a3aeb3', '#58626b')
const FANG = dye('#fff4d2', '#e2cf9c', '#94794f')
const GUMS = dye('#b0454c', '#6c1f2b', '#350d17')
const TONGUE = dye('#d1545c', '#932f3a', '#4f1620')
const STAINED = dye('#a85a58', '#70323a', '#3a1820')
const CLAW = dye('#6d5b5e', '#30232a', '#140d13')

/** Dziura na wylot: czarne oko w krwawej obwódce i strużki, które z niego spływają. `out` to kierunek, w który patrzy. */
export function pierced(m: Model, at: Vec, out: Vec, size: number): void {
  m.along(at, [0, 1, 0], out, () => {
    const disc = (radius: number, far: number, material: Dye) =>
      m.patch(Array.from({ length: 8 }, (_, i): Vec => [Math.sin(i * 0.785) * radius * (i % 2 ? 1 : 1.18), Math.cos(i * 0.785) * radius, far]), material)
    disc(size * 1.55, 0.05, GORE)
    disc(size, 0.3, HOLLOW)
    for (const [x, long] of [[-0.55, 3.4], [0.5, 2.2]]) m.tube([[x * size, -size, 0.2], [x * size, -size * long, 0.1]], [size * 0.3, size * 0.14], GORE, { sides: 4 })
  })
}

/** Kuty gwóźdź z szerokim łebkiem: ostrze w punkcie (0, 0), a trzon biegnie w górę osi y. */
export function ironNail(m: Model, long: number, thick: number): void {
  m.tube([[0, 0, 0], [0, long * 0.22, 0], [0, long, 0]], [thick * 0.15, thick * 0.75, thick], IRON, { sides: 4 })
  m.loft([{ y: long - thick * 0.2, rx: thick * 2.3, rz: thick * 2.3 }, { y: long + thick, rx: thick * 1.9, rz: thick * 1.9 }], 6, IRON)
}

/** Laska z sękatego kija: gałka siedzi w dłoni, w punkcie (0, 0), a okuty koniec jest o `long` niżej. */
export function cane(m: Model, long: number, size = 1): void {
  m.tube([[0, size * 1.5, 0], [size * 0.3, -long * 0.3, 0], [-size * 0.3, -long * 0.62, 0], [0, -long * 0.93, 0]], [size * 1.25, size * 1.05, size * 1.15, size * 0.85], BOOT, { sides: 6 })
  for (const [y, x] of [[0.24, 1], [0.5, -1], [0.74, 0.8]]) m.ball([x * size * 0.7, -long * y, size * 0.5], [size * 0.9, size * 1.1, size * 0.8], STRAP, 5)
  m.tube([[0, -long * 0.92, 0], [0, -long, 0]], [size * 1.05, size * 0.5], IRON, { sides: 6 })
  // Srebrna gałka w kształcie wilczego łba.
  m.ball([0, size * 3, 0], [size * 2, size * 1.9, size * 2], IRON, 7)
  m.tube([[0, size * 3, size], [0, size * 2.7, size * 4]], [size * 1.3, size * 0.7], IRON, { sides: 5 })
  for (const side of SIDES) m.tube([[side * size, size * 4, -size * 0.2], [side * size * 1.3, size * 6, -size * 0.6]], [size * 0.7, 0.05], IRON, { sides: 4 })
}

// ---------- Człowiek ----------

const HEAD: readonly Ring[] = [
  { y: -0.6, rx: 3.8, rz: 3.8, z: 2.4 },
  { y: 3, rx: 6.3, rz: 6.4, z: 1.4 },
  { y: 8.4, rx: 7.5, rz: 7.7, z: 0.4 },
  { y: 14.4, rx: 7.2, rz: 7.8 },
  { y: 17.6, rx: 5.6, rz: 6.4, z: -0.4 },
]
const CHEST: readonly Ring[] = [
  { y: 43, rx: 11.4, rz: 8.4 },
  { y: 51, rx: 13, rz: 9.2 },
  { y: 60, rx: 15.6, rz: 9.8 },
  { y: 65.4, rx: 13.4, rz: 8.4 },
  { y: 69, rx: 7, rz: 5.8 },
]
/** Kosmyki zaczesane do tyłu: kąt od przodu i długość. */
const LOCKS: readonly (readonly [number, number])[] = [[1.62, 15], [1.8, 21], [2.1, 24], [2.45, 26], [2.9, 27], [3.35, 27], [3.8, 26], [4.2, 24], [4.48, 21], [4.66, 15]]

/** Łeb Łowcy: orli nos, brwi ściągnięte w gniewie, broda na pierś i długie czarne włosy. */
function hunterHead(m: Model, t: number, awake: boolean, wild: number, sway: number): void {
  const at = onFront(HEAD)
  m.loft([{ y: -5, rx: 5.2, rz: 5 }, { y: 2, rx: 5.2, rz: 5 }], 7, SKIN)
  m.loft(HEAD, 9, SKIN)
  m.tube([at(0, 11.4), add(at(0, 8.6), [0, 0, 1.4]), add(at(0, 6.6), [0, 0, 2.3])], [0.9, 1.2, 1.7], SKIN, { sides: 5 })
  for (const side of SIDES) {
    m.ball([side * 7.4, 8, -0.4], [1.2, 2.2, 1.6], SKIN, 5)
    const lifted = (x: number, y: number, far = 0): Vec => add(at(side * x, y), [0, 0, far])
    if (!awake) m.tube([lifted(1.6, 9), lifted(3.2, 8.4), lifted(4.8, 9)], [0.4], INK, { sides: 4 })
    else {
      // Gdy budzi się bestia, oczy zapalają się na żółto.
      m.patch([lifted(1.4, 8), lifted(4.8, 8.3), lifted(4.8, 9.8), lifted(1.6, 9.3)], wild > 0.25 ? AMBER : EYE_WHITE)
      m.patch([lifted(2.5, 8, 0.25), lifted(3.7, 8.1, 0.25), lifted(3.7, 9.7, 0.25), lifted(2.5, 9.6, 0.25)], wild > 0.25 ? EMBER : INK)
    }
    m.tube([lifted(0.9, 9.7, 0.6), lifted(3.2, 10.9, 0.7), lifted(6, 11.3)], [0.8, 1.15, 0.5], BLACK_HAIR, { sides: 4 })
    // Wąsy spływają w brodę.
    m.tube([lifted(0.3, 5.1, 0.9), lifted(2.8, 4, 1), lifted(4.6, 1.4, 0.6)], [1.1, 1.4, 0.8], BLACK_HAIR, { sides: 5 })
  }
  // Broda: gęsta, kanciasta, sięga na pierś.
  m.loft(
    [
      { y: -10, rx: 1.2, rz: 1, z: 7.4 + sway * 0.2 },
      { y: -6, rx: 4, rz: 2.8, z: 6.8 },
      { y: -1, rx: 6, rz: 4.6, z: 4.6, folds: 0.12 },
      { y: 3.4, rx: 6.9, rz: 5.8, z: 2.3, folds: 0.05 },
    ],
    10,
    BLACK_HAIR,
  )
  if (m.detailed) for (const x of [-3.4, -1.2, 1.1, 3.2]) m.tube([[x, 1.6, 8.2 - Math.abs(x) * 0.3], [x * 0.8, -4, 9.2], [x * 0.5, -9 - (x > 0 ? 1.6 : 0), 8.4]], [0.5, 0.7, 0.15], HAIR_SHEEN, { sides: 4 })
  if (awake && wild > 0.3) for (const side of SIDES) m.tube([add(at(side * 1.5, 3.2), [0, 0, 1.6]), add(at(side * 1.7, 3.2 - wild * 3.4), [0, 0, 1.8])], [0.6, 0.1], FANG, { sides: 4 })

  // Włosy gładko zaczesane od czoła.
  m.loft([{ y: 3, rx: 7.2, rz: 6.6, z: -2.2 }, { y: 9, rx: 8.1, rz: 8.2, z: -0.9 }, { y: 14.6, rx: 7.9, rz: 8.5, z: -0.5 }, { y: 18.4, rx: 6.2, rz: 7.2, z: -0.7 }, { y: 20.2, rx: 2.8, rz: 3.6, z: -1.4 }], 11, BLACK_HAIR, { gap: 1.35 })
  // Czoło jest wysokie, a włosy zaczynają się dopiero nad nim.
  m.loft([{ y: 14.6, rx: 7.9, rz: 6.9, z: -2.2 }, { y: 17.6, rx: 7, rz: 7.4, z: -1.2 }, { y: 20.6, rx: 3.4, rz: 4.6, z: -2 }], 11, BLACK_HAIR)
  if (m.detailed) for (const x of [-4, -1.4, 1.2, 3.8]) m.tube([[x, 17.4, 6 - Math.abs(x) * 0.4], [x * 1.1, 20.4, 1.4], [x * 1.4, 18.6, -6]], [0.5, 0.8, 0.5], HAIR_SHEEN, { sides: 4 })
  const locks = () => LOCKS.forEach(([angle, long], i) => {
    const [side, ahead] = [Math.sin(angle), Math.cos(angle)]
    const wind = awake ? Math.sin(t * 1.5 + i * 1.3) * 0.7 + sway * 0.4 : 0
    const rise = wild * (4 + (i % 3) * 3)
    m.tube([[side * 6.6, 13.4, ahead * 6.8 - 0.8], [side * 8.6, 6, ahead * 8.6 - 1.2], [side * (9.4 + rise * 0.5) + wind, 8 - long * 0.55 + rise, ahead * 9.4 - 1.6], [side * (8.8 + rise) + wind * 2, 11 - long + rise * 1.6, ahead * 9.2 - 2.2]], [1.8, 2.6, 2.2, 0.3], i % 3 === 1 ? HAIR_SHEEN : BLACK_HAIR, { sides: 5 })
  })
  if (m.detailed) locks()
  else m.merged(locks)
}

export function buildHunter(m: Model, { look, stance, candle, gaze = 0, stride = 0, blade: held, pose, wounds = 0, rite = null, wild = 0 }: Posed, t: number): void {
  const accent = accentOf(look)
  const awake = pose.shut <= 0.5
  const show = stance === 'show'
  const sunk = pose.crouch * 14 + pose.kneel * 11
  const hem = (y: number) => Math.max(y, sunk + 1.4 + (y - 9) * 0.4)
  const up = awake ? Math.sin(t * (1.8 + wild * 6)) * (0.7 + wild * 1.4) : 0
  const sway = awake ? Math.sin(t * 1.2) * 1.1 : 0

  // Ciężkie, znoszone buty.
  for (const side of SIDES) {
    // Prawa noga jest sztywna: nie zgina się i powłóczy za ciałem.
    const step = stride * side * (side > 0 ? 0.45 : 1)
    const foot = Math.max(0, step) * (side > 0 ? 0.6 : 3)
    m.tube([[side * 5, 41 - sunk, 0], [side * (6.6 + pose.crouch * 3), 28 + foot * 0.6 - sunk * 0.3, 1.4 + step * 4.6 + sunk * 0.75], [side * 7, 15 + foot - pose.kneel * 8, step * 7.4 + pose.kneel * 6]], [4.8, 5.6, 4.6], LINING, { sides: 6 })
    m.within([side * 7.2, foot + pose.kneel * 5, step * 7.4 - pose.kneel * 7], [step * -0.2 + pose.kneel * 1.2, side * 0.2, 0], () => {
      m.loft([{ y: 0, rx: 4.9, rz: 9.4, z: 3.4 }, { y: 3.8, rx: 5, rz: 8.8, z: 3 }, { y: 8.4, rx: 4.5, rz: 5.6, z: 0.4 }, { y: 18, rx: 5.1, rz: 5.5 }], 8, BOOT)
      m.loft([{ y: -0.2, rx: 5.2, rz: 9.8, z: 3.4 }, { y: 1.5, rx: 5.3, rz: 9.7, z: 3.4 }], 8, INK)
      if (m.detailed) for (const y of [7, 10.6, 14]) m.tube([[-3.4, y, 5.2 + (y < 8 ? 1.6 : 0)], [3.4, y + 1.2, 5.2 + (y < 8 ? 1.4 : 0)]], [0.45], STRAP, { sides: 4 })
    })
  }

  m.enter([0, -sunk, 0], [0, 0, 0])
  // Płaszcz do kostek: z przodu rozchylony, na dole wystrzępiony.
  const swing = stride * 1.4 + sway * 0.7
  const coat: readonly Ring[] = [
    { y: hem(8), rx: 17.4, rz: 14.8, x: swing, z: -0.8, folds: 0.1, ragged: pose.crouch > 0.4 ? 0.6 : 3 },
    { y: hem(24), rx: 15.4, rz: 13, x: swing * 0.5, z: -0.4, folds: 0.08 },
    { y: 44, rx: 12.6, rz: 9.8, folds: 0.02 },
  ]
  m.loft([{ y: hem(17), rx: 9.4, rz: 8.6 }, { y: 44, rx: 9.6, rz: 7.6 }], 8, SHIRT)
  m.loft(coat, 14, COAT, { gap: 0.32 })
  const angle = 0.33
  for (const side of SIDES) {
    const edge = coat.map(({ y, rx, rz, x = 0, z = 0 }): Vec => [x + Math.sin(side * angle) * rx, y, z + Math.cos(angle) * rz + 0.4])
    m.ribbon(edge, edge.map(([x, y, z]): Vec => [x + side * 3.2, y - 0.6, z - 0.3]), LAPEL)
  }

  m.hinge([0, 43, 0], [pose.pitch - wild * 0.12, 0, pose.roll])
  const swell = 1 + wild * 0.2
  const chest = CHEST.map((ring) => ({ ...ring, rx: ring.rx * (ring.y > 50 ? swell : 1), rz: ring.rz * (ring.y > 50 ? swell : 1), y: ring.y > 50 ? ring.y + up : ring.y }))
  const front = onFront(chest, 0.5)
  m.loft(chest, 12, COAT)
  // Ciemna koszula między szerokimi klapami.
  const rows = [44, 51, 58 + up, 65 + up]
  m.ribbon(rows.map((y, i) => front(-2 - i * 1.1, y)), rows.map((y, i) => front(2 + i * 1.1, y)), SHIRT)
  for (const side of SIDES) {
    const point = (x: number, y: number, far = 0.5): Vec => add(front(side * x, y), [0, 0, far])
    m.ribbon([point(2, 44), point(3.2, 51), point(4.4, 58 + up), point(5, 65.6 + up)], [point(3.6, 44), point(8, 52.4), point(11.4, 60 + up), point(8.8, 66.6 + up, 0)], LAPEL)
    m.ribbon([point(11.4, 60 + up, 0.7), point(9, 62.6 + up, 0.7)], [point(9.6, 58.4 + up, 0.7), point(6, 60.6 + up, 0.7)], COAT)
  }
  // Pas w kolorze gracza i bandolier z gwoździami do egzorcyzmów.
  m.loft([{ y: 42, rx: 12.8, rz: 9.8 }, { y: 46, rx: 12.6, rz: 9.6 }], 12, accent)
  m.box([0, 44, 9.9], [5, 4.6, 1.4], IRON)
  const strap = [front(-9.6, 62 + up), front(-4, 56 + up), front(2.4, 50), front(7.4, 46)].map((p) => add(p, [0, 0, 1]))
  m.tube(strap, [[1.7, 0.7]], STRAP, { sides: 4 })
  for (let i = 0; i < 5; i++) {
    const along = 0.3 + i * 0.55
    const step = Math.min(2, Math.floor(along))
    m.along(add(between(strap[step], strap[step + 1], along - step), [-0.4, -3.4, 0.9]), [0.25, 1, 0], [0, 0, 1], () => ironNail(m, 5.2, 0.62))
  }

  // Postawiony kołnierz.
  m.loft([{ y: 64 + up, rx: 9.4, rz: 7.6, z: -1.2 }, { y: 69 + up, rx: 9.8, rz: 8.4, z: -1.8 }, { y: 73.4 + up, rx: 10.8, rz: 9, z: -2.6, folds: 0.05 }], 10, LAPEL, { gap: 1 })

  // Sierść rozrywa płaszcz na plecach i barkach.
  if (wild > 0.05) {
    const spikes = () => {
      for (let i = 0; i < 22; i++) {
        const turn = 1.1 + (i % 11) * 0.41
        const y = (i < 11 ? 63 : 53) + hash2(i, 5) * 5
        const long = wild * (7 + hash2(i, 6) * 9)
        const [side, ahead] = [Math.sin(turn), Math.cos(turn)]
        const root: Vec = [side * 13.4 * swell, y, ahead * 8.6 * swell]
        m.tube([root, add(root, [side * long * 0.7, long * 0.5, ahead * long * 0.7]), add(root, [side * long * 1.1, long * 0.3 + Math.sin(t * 22 + i) * 1.4, ahead * long * 1.2])], [2.4, 1.9, 0.2], i % 3 ? FUR : MANE, { sides: 4 })
      }
    }
    if (m.detailed) spikes()
    else m.merged(spikes)
  }

  const reach = (side: 1 | -1, hand: Vec) => {
    const elbow = arm(m, side, [side * 14.2 * swell, 62.4 + up, 0], hand, 13, [5.6 * swell, 5, 4.1], COAT, COAT)
    band(m, elbow, hand, [0.66, 0.86], 4.8, LAPEL)
    m.tube([between(elbow, hand, 0.84), hand], [2.9, 2.7], SKIN, { sides: 6 })
    fist(m, hand, wild > 0.5 ? HIDE : SKIN, 4.1)
    for (let i = 0; wild > 0.15 && i < 3; i++) m.tube([add(hand, [(i - 1) * 2.2, -2, 2]), add(hand, [(i - 1) * 3.2, -3 - wild * 7, 3 + wild * 3])], [1.1, 0.15], CLAW, { sides: 4 })
    if (wounds > (side > 0 ? 0 : 1)) {
      pierced(m, add(hand, [side * 0.6, 0.2, 4.7]), [0, 0.2, 1], 1.7)
      pierced(m, add(hand, [side * 4.3, 0.2, 0]), [side, 0.1, 0], 1.6)
      pierced(m, add(hand, [0, 0.2, -4.4]), [0, 0.1, -1], 1.5)
    }
  }
  const posed = (side: 1 | -1, calm: Vec) => handOf(pose, side, calm, side < 0 ? [-25, 47, 0] : [24, 66, 1])
  if (pose.limp > 0.5) {
    reach(-1, posed(-1, [-17, 43, 4]))
    reach(1, posed(1, [17, 43, 4]))
  } else if (rite) {
    // Dłoń podstawiona pod gwóźdź i pięść, która go wbija.
    const { hand: side, drive, through } = rite
    const palm: Vec = [side * 9, 49 + up * 0.4, 18]
    const depth = drive * (through ? 10 : 2.6)
    const axis: Vec = [side * -0.55, 0.8, 0.2]
    const grip = add(palm, axis, 17 - depth + (1 - Math.min(1, drive * 3)) * 4)
    reach(side, palm)
    reach(side > 0 ? -1 : 1, add(grip, [side * -2, 1.4, -1.4]))
    m.along(add(palm, axis, 3.4 - depth), axis, [0, 0, 1], () => ironNail(m, 15, 1.05))
    if (drive > 0.1) pierced(m, add(palm, [0, 3.9, 1.6]), [0, 0.9, 0.5], 0.7 + drive * (through ? 1.3 : 0.4))
  } else {
    const flail: Vec = [Math.sin(t * 31) * 2.4 * wild, Math.sin(t * 27) * 2 * wild, 0]
    const spread = wild * 8
    const calm: Vec = held ? add(cutAt(held.swing), [-2, 3, 1]) : [-17.6 - spread, 41.6 + up * 0.5 + spread * 1.2, 4 - stride * 5 + spread * 0.5]
    const free = add(posed(-1, show && !held ? [-15, 56 + Math.sin(t * 1.8) * 1.4, 13] : calm), flail)
    reach(-1, free)
    if (held) blade(m, free, held)
    else if (!show && wild === 0 && pose.arms < 0.3 && pose.brace < 0.3) {
      // W wolnej ręce laska: stawia ją razem ze sztywną nogą.
      const foot: Vec = [free[0] - 1.6, sunk + 0.4 + Math.max(0, -stride) * 2, free[2] + 3.4 + stride * 4]
      m.along(free, [free[0] - foot[0], free[1] - foot[1], free[2] - foot[2]], [0, 0, 1], () => cane(m, Math.hypot(free[0] - foot[0], free[1] - foot[1], free[2] - foot[2])))
    } else if (show) m.along(add(free, [0.4, -4, 2.6]), [0.2, 1, 0.2], [0, 0, 1], () => ironNail(m, 15, 1.2))
    const lit = candle || show
    const hand = add(posed(1, lit ? [FIGURE_FLAME[0], FIGURE_FLAME[1] - 15.5, FIGURE_FLAME[2]] : [17.6 + spread, 41.6 + up * 0.5 + spread * 1.2, 4 + stride * 5]), wild > 0 ? flail : [0, 0, 0])
    if (lit) candleIn(m, hand)
    reach(1, hand)
  }

  m.within([0, 69.4 + up * 1.1, 0.6], [awake ? pose.head - wild * 0.55 : -0.1, awake ? -gaze : 0, awake ? Math.sin(t * 0.9) * 0.025 + Math.sin(t * 29) * 0.14 * wild : 0.14], () => hunterHead(m, t, awake, wild, sway))
}

// ---------- Bestia ----------

interface Wolf {
  fur: Dye
  /** Jak szeroko rozwarta jest paszcza (0–1). */
  open: number
  /** Ile par oczu świeci. */
  eyes: number
  /** Czy z kłów kapie krew. */
  gory?: boolean
}

/** Wilczy łeb: środek czaszki w punkcie (0, 0), pysk biegnie wzdłuż osi z. */
function wolf(m: Model, { fur, open, eyes, gory = false }: Wolf, t: number, seed: number): void {
  const [high, low] = [open * 5.4, open * 11]
  m.ball([0, 0.6, -0.6], [6.6, 6, 6.8], fur, 8)
  m.ball([0, -1.6 - open * 2.4, 6.6], [3.9, 1.6 + open * 4.6, 6.4], HOLLOW, 7)
  m.tube([[0, 2, 3], [0, 1.9 + high * 0.55, 10], [0, 1 + high, 17]], [[5.4, 4], [3.9, 2.8], [2.7, 2.1]], MUZZLE, { sides: 7 })
  m.tube([[0, 0.2, 5], [0, high * 0.55 - 0.4, 11], [0, high - 0.9, 16.4]], [[3.9, 1], [2.9, 0.9], [2, 0.8]], GUMS, { sides: 5 })
  m.tube([[0, -3.4, 1], [0, -3.8 - low * 0.55, 8.4], [0, -3 - low, 13.6]], [[4.8, 2.6], [3.4, 1.7], [2, 1.2]], fur, { sides: 7 })
  m.tube([[0, -2.4, 4], [0, -2.4 - low * 0.55, 8.8], [0, -1.7 - low, 13]], [[3.2, 0.7], [2.4, 0.7], [1.4, 0.5]], GUMS, { sides: 5 })
  m.ball([0, 2.2 + high, 17.8], [1.9, 1.5, 1.5], INK, 6)
  if (open > 0.25) m.tube([[0, -2.2 - low * 0.3, 5], [Math.sin(t * 3 + seed) * 0.6, -1 - low * 0.6, 10], [Math.sin(t * 3 + seed) * 1.6, -2.4 - low * 0.95, 14.6]], [[2.2, 0.6], [2, 0.5], [1, 0.3]], TONGUE, { sides: 5 })
  for (const side of SIDES) {
    // Kły: z przodu najdłuższe.
    for (const [z, long] of m.detailed ? [[15.4, 4.8], [12.4, 2.6], [9.6, 3], [7, 2.2]] : [[15, 5], [9.6, 3.4]]) {
      const part = (z - 3) / 14
      const x = side * (3.5 - part * 1.7)
      m.tube([[x, 0.8 + high * part * 0.95, z], [x * 1.05, 0.6 + high * part - long, z + 0.7]], [0.95, 0.1], FANG, { sides: 4 })
      const y = -2.6 - low * Math.min(1, z / 14)
      m.tube([[x * 0.8, y, z - 2.6], [x * 0.85, y + long * 0.85, z - 2]], [0.8, 0.1], FANG, { sides: 4 })
    }
    for (let i = 0; i < eyes; i++) {
      const [x, y, z] = [side * (3.5 + i * 1.7), 3.5 + i * 0.3 + (i % 2) * 1.8, 5.6 - i * 3]
      m.patch([[x - side * 1.9, y - 1, z + 1.7], [x + side * 0.4, y - 1.4, z + 1.3], [x + side * 2.4, y + 1.4, z - 0.4], [x, y + 1.5, z + 0.9]], AMBER)
      m.shine([x, y, z + 1.6], 3.2, AMBER.tones[3])
      m.patch([[x - side * 0.3, y - 0.8, z + 1.9], [x + side * 0.4, y - 0.7, z + 1.7], [x + side * 0.3, y + 0.8, z + 1.4]], INK)
      m.tube([[x - side * 2.4, y + 0.3, z + 1.7], [x + side * 2.4, y + 2.6, z - 0.4]], [0.7, 0.5], fur, { sides: 4 })
    }
    const flick = Math.sin(t * 1.9 + seed + side) > 0.93 ? 0.8 : 0
    m.tube([[side * 3.8, 4.4, -1.8], [side * (5.4 + flick), 8.6, -3.4], [side * (6.4 + flick * 2), 13.4, -6]], [[2.7, 1.4], [2, 1], [0.2, 0.2]], fur, { sides: 5 })
    m.tube([[side * 4.6, -0.4, -1], [side * 6.8, -3.6, -3.4], [side * 7, -8, -6.4]], [2.6, 2.2, 0.2], fur, { sides: 4 })
  }
  if (gory) for (const [x, z, late] of [[-1.8, 14.6, 0], [1.6, 11, 1.7], [0.4, 13.4, 3.1]]) {
    const drop = (t * 0.7 + late) % 1
    m.tube([[x, -2.6 - low * (z / 14), z], [x, -4.4 - low * (z / 14) - drop * 5, z]], [0.55, 0.3], GORE, { sides: 4 })
  }
}

/** Łapa o długich palcach, które od połowy są czerwone od krwi, i z zakrzywionymi pazurami. */
function paw(m: Model, at: Vec, out: Vec, size: number, spread: number): void {
  m.along(at, out, [0, 1, 0], () => {
    m.ball([0, 0.6, 0], [3.6, 3.4, 2.4], HIDE, 7)
    for (let i = 0; i < 4; i++) {
      const aside = i - 1.5
      const long = i === 1 || i === 2 ? 11 : 9
      const x = (far: number) => aside * (1.5 + far * spread)
      m.tube([[x(0), 2, 0.4], [x(0.6), long * 0.45, 2.4]], [1.45, 1.3], HIDE, { sides: 5 })
      m.tube([[x(0.6), long * 0.43, 2.4], [x(1), long * 0.86, 0.6]], [1.3, 1], STAINED, { sides: 5 })
      m.tube([[x(1), long * 0.82, 0.7], [x(1.15), long * 1.1, 0.7], [x(1.2), long * 1.36, -1.2]], [0.95, 0.7, 0.1], CLAW, { sides: 4 })
    }
  }, size)
}

/** Grzywa: skąd wyrasta kosmyk, jak jest długi i na którą stronę opada. */
const TUFTS: readonly (readonly [x: number, y: number, z: number, long: number, lean: number])[] = [
  [0, 66, 20, 20, 0], [-5, 64, 18, 21, -0.5], [5, 64, 18, 21, 0.5], [-9, 59, 17, 19, -0.9], [9, 59, 17, 19, 0.9],
  [0, 65, 12, 25, 0.1], [-6, 63, 10, 25, -0.5], [6, 63, 10, 25, 0.5], [-11, 56, 10, 20, -1], [11, 56, 10, 20, 1],
  [0, 62, 3, 24, -0.1], [-7, 58, 1, 22, -0.6], [7, 58, 1, 22, 0.6], [0, 55, -7, 20, 0.1], [-6, 50, -9, 17, -0.6], [6, 50, -9, 17, 0.6], [0, 45, -17, 14, 0],
]

export function buildBeast(m: Model, { look, stance, stride = 0, blade: held, gaze = 0, pose, wounds = 0, wild = 0 }: Posed, t: number): void {
  const accent = accentOf(look)
  const awake = pose.shut <= 0.5
  const howl = stance === 'show' ? 1 : wild
  const up = awake ? Math.sin(t * 2.5) * 0.9 : 0
  const sway = awake ? Math.sin(t * 1.3) * 1.4 : 0
  const strike = held?.swing ?? 0
  const rear = Math.min(1, pose.arms * 0.7 + howl * 0.35)
  const sunk = pose.crouch * 15 + pose.kneel * 8
  const bound = Math.abs(stride)

  // Tylne łapy zawsze zostają na ziemi.
  for (const side of SIDES) {
    const step = stride * -side
    const [x, z] = [side * 12.5, -17 + step * 9]
    const foot = Math.max(0, step) * 4
    m.merged(() => {
      m.tube([[side * 7.5, 33 - sunk * 0.6, -21], [side * 14, 24 - sunk * 0.4 + foot * 0.5, -9 + step * 5], [x, 13 + foot, -24 + step * 8]], [9, 7, 3.6], FUR, { sides: 7 })
      m.tube([[x, 13 + foot, -24 + step * 8], [x, 3.4 + foot, z - 3]], [3.4, 2.8], HIDE, { sides: 6 })
    })
    paw(m, [x, 2.8 + foot, z - 2], [side * 0.15, -0.1, 1], 0.72, 0.5)
  }
  // Puszysty, ciemny ogon.
  m.tube([[0, 33 - sunk * 0.5, -27], [-3 + sway, 40, -37], [-7 + sway * 2.4, 37 + up, -48], [-10 + sway * 3.4, 26 + up, -57], [-10 + sway * 4, 17 + up, -61]], [3.6, 6, 7.4, 5.2, 0.3], MANE_DARK, { sides: 7 })
  if (m.detailed) for (let i = 0; i < 6; i++) m.tube([[-5 + sway * 2, 38 - i * 1.4, -43 - i * 2.4], [-9 + sway * 3 + (i % 2) * 6, 30 - i * 3, -52 - i * 1.8]], [2.6, 0.2], FUR, { sides: 4 })

  m.enter([0, -sunk, 0], [0, 0, 0])
  // Tułów obraca się w biodrach: przy zamachu i wyciu bestia staje dęba.
  m.hinge([0, 32, -20], [pose.pitch * 0.45 - rear * 0.55 + stride * 0.07 - strike * 0.05, 0, pose.roll * 0.7])
  const spine: readonly Vec[] = [[0, 30, -29], [0, 34, -19], [0, 41 + up * 0.4, -5], [0, 49 + up, 8], [0, 53 + up, 18]]
  m.tube(spine, [[7, 7], [11, 11], [12.6, 13.4], [15.4, 14.4], [11.4, 11]], FUR, { sides: 10, front: [0, 1, 0] })
  m.tube([[0, 26, -17], [0, 29, -4], [0, 36 + up, 10]], [[7, 4], [9, 5], [9, 6]], HIDE, { sides: 7, front: [0, 1, 0] })

  // Srebrne łuski na łopatkach, ostre jak klingi.
  for (const side of SIDES) {
    for (let row = 0; row < 3; row++) {
      for (let i = 0; i < 4 - (row === 2 ? 1 : 0); i++) {
        const z = 11 - i * 5.6 - (row % 2) * 2.6
        const y = 58 - row * 6.4 - i * 1.7 + up
        const x = side * (12.2 + row * 1.9 - i * 0.5)
        m.patch([[x, y, z + 2.8], [x + side * 1.7, y - 4.6, z + 2], [x + side * 1.5, y - 10.4, z - 2.6], [x + side * 1.3, y - 5, z - 3.2], [x - side * 0.2, y, z - 2.6]], PLATE)
        if (m.detailed) m.tube([[x + side * 0.3, y - 0.4, z], [x + side * 1.9, y - 9.6, z - 2.2]], [0.3], INK, { sides: 4 })
      }
    }
  }

  // Z boku wyrastają kolejne wilki: rude łby, które kłapią na własną rękę, i cudze łapy.
  const snap = (seed: number) => (awake ? 0.45 + Math.max(0, Math.sin(t * 2.7 + seed)) * 0.5 : 0.2)
  m.along([-14, 31, -9], [-0.3, 1, 0.1], [-0.65, -0.1, 1], () => wolf(m, { fur: RUST, open: snap(1.2), eyes: 1, gory: true }, t, 1.2), 0.72)
  m.along([-12.4, 20, -13], [-0.9, 0.5, 0], [-0.4, -0.45, 1], () => wolf(m, { fur: MANE, open: snap(3.4), eyes: 1 }, t, 3.4), 0.6)
  m.along([13, 28, -13], [0.4, 1, 0], [0.9, 0, 0.7], () => wolf(m, { fur: RUST, open: snap(5), eyes: 1 }, t, 5), 0.6)
  for (const [x, y, z, out] of [[-12, 38, -18, -1], [11, 40, -14, 1], [9, 22, -6, 1]]) {
    const kick = awake ? Math.sin(t * 3.3 + z) * 1.2 : 0
    m.tube([[x, y, z], [x + out * 7, y - 2 + kick, z - 3], [x + out * 9, y - 9 + kick, z + 1]], [3, 2.2, 1.4], RUST, { sides: 5 })
    m.ball([x + out * 9.2, y - 10 + kick, z + 2.4], [1.6, 1.4, 2.6], HIDE, 5)
  }

  // Grzywa płynie w tył, jakby zawsze wiał na nią wiatr.
  const mane = () => TUFTS.forEach(([x, y, z, long, lean], i) => {
    const wind = awake ? Math.sin(t * (2 + bound * 4) + i * 1.1) * 1.6 : 0
    const rise = 0.42 + bound * 0.1 + hash2(i, 8) * 0.24
    m.tube([[x, y - 5 + up, z], [x + lean * 5, y + long * rise * 0.5 + up, z - long * 0.35], [x + lean * 9 + wind, y + long * rise * 0.62 + up, z - long * 0.8], [x + lean * 11 + wind * 2, y + long * rise * 0.2 + wind + up, z - long * 1.35]], [3.6, 4.2, 3, 0.2], i % 3 === 1 ? MANE_DARK : MANE, { sides: 5 })
  })
  if (m.detailed) mane()
  else m.merged(mane)

  // Przednie łapy: bardzo długie i ciemne; jedna uderza, druga podpiera.
  for (const side of SIDES) {
    const step = stride * side
    const striking = side < 0 && held ? 1 : 0
    const shoulder: Vec = [side * 13, 49 + up, 11]
    const rest: Vec = [side * 17, 3.4 + sunk + Math.max(0, step) * 7, 27 + step * 15]
    const lifted: Vec = [side * 21, 47 + Math.sin(t * 3 + side) * 2, 34]
    // Zamach zza głowy, a potem cięcie na skos przez wroga.
    const cut = between([-23, 63, 22], [3, 29, 46], strike)
    const hand = striking ? cut : between(rest, lifted, rear)
    const elbow = jointOf(shoulder, hand, 29, 28, [side * 0.8, 0.35, -1])
    m.merged(() => {
      m.ball(shoulder, [8.4, 9.4, 8.4], FUR, 8)
      m.tube([shoulder, elbow], [8, 5], FUR, { sides: 7 })
    })
    m.tube([elbow, between(elbow, hand, 0.5), hand], [5, 4, 3], HIDE, { sides: 7 })
    m.tube([add(elbow, [0, 1, 0]), add(elbow, [side * 3, -4, -6])], [4, 0.3], MANE_DARK, { sides: 4 })
    // Strzęp ubrania w kolorze gracza.
    band(m, elbow, hand, [0.24, 0.4], 5.2, accent)
    if (side > 0) m.ribbon([between(elbow, hand, 0.26), add(between(elbow, hand, 0.26), [side * 5 + sway, -7, -5])], [between(elbow, hand, 0.4), add(between(elbow, hand, 0.4), [side * 4 + sway, -9, -6])], accent)
    const down = striking ? between([-0.2, 0.7, 0.7], [0.5, -0.5, 0.8], strike) : between([side * 0.12, -0.12, 1], [0, 0.3, 1], rear)
    paw(m, hand, down as Vec, 1.12, striking ? 0.9 : 0.55)
    if (wounds > (side > 0 ? 0 : 1)) pierced(m, add(hand, [0, 3, 0.6]), [0, 1, 0.15], 1.5)
  }

  // Trzy łby zrośnięte wokół jednej wielkiej paszczy.
  const bite = held ? 0.45 + Math.sin(strike * Math.PI) * 0.55 : 0
  const open = Math.max(howl, bite, pose.head > 0.5 ? 0.9 : 0, awake ? 0.38 + Math.sin(t * 1.7) * 0.14 : 0.2)
  m.within([0, 55 + up, 21 + strike * 5], [(awake ? pose.head * 0.6 : 0.3) + 0.12 - howl * 0.75 + rear * 0.3, awake ? -gaze * 0.7 : 0, Math.sin(t * 1.1) * 0.05 + howl * Math.sin(t * 23) * 0.05], () => {
    m.tube([[0, -4, -8], [0, 0, 2]], [12, 9.4], FUR, { sides: 8 })
    m.along([0, 0.6, 8], [0, 1, 0], [0, -0.05, 1], () => wolf(m, { fur: FUR, open: 0.3 + open * 0.7, eyes: 3, gory: true }, t, 0), 1.55)
    m.along([-9.4, 8.6, 5], [-0.6, 1, -0.2], [-0.55, 0.34, 1], () => wolf(m, { fur: HIDE, open: open * 0.9, eyes: 2 }, t, 2.2), 0.98)
    m.along([10, 1.4, 5], [1, 0.45, -0.1], [0.55, -0.1, 1], () => wolf(m, { fur: FUR, open: open * 0.8, eyes: 2 }, t, 4.1), 0.92)
  })
}

/** Ciemna krew i nawilżone kły: te same materiały mają łapy widziane z pierwszej osoby. */
export const BEAST_SKIN = { fur: FUR, hide: HIDE, stained: STAINED, claw: CLAW, gore: GORE, dark: GORE_DARK } as const
export const HUNTER_SKIN = { skin: SKIN, coat: COAT, lapel: LAPEL } as const

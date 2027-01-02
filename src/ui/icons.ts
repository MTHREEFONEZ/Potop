import type { ItemKind, MonsterKind } from '../game/types.ts'
import { bitmap, drawBitmap, drawCentered, enlarge, recolor, type Bitmap } from '../render/bitmap.ts'
import { BONE, GOLD, IRON, LEATHER, PIT } from '../render/inks.ts'
import { C, dim, tones, type Color } from '../render/palette.ts'
import { Brush, hash2, type Ink, type PixelBuffer } from '../render/spray.ts'

// Rysunki interfejsu. Jeden piksel rysunku to jeden piksel gry.

const HEART = bitmap(
  '..qqq.qqq..',
  '.qRRRqRRRq.',
  'qRPPRRRRRrq',
  'qRPRRRRRRrq',
  'qRRRRRRRRrq',
  'qrRRRRRRrrq',
  '.qrRRRRrrq.',
  '..qrRRrrq..',
  '...qrrrq...',
  '....qqq....',
)
const SMALL_HEART = bitmap(
  '.RR.RR.',
  'RPRRRRr',
  'RRRRRRr',
  '.RRRRr.',
  '..RRr..',
  '...r...',
)
/** Po straconym życiu zostaje tylko ciemne zagłębienie. */
const hollow = (heart: Bitmap): Bitmap => recolor(heart, (color) => dim(color, 0.3))

export const HEARTS = {
  large: { width: HEART.width, height: HEART.height, full: HEART, empty: hollow(HEART) },
  small: { width: SMALL_HEART.width, height: SMALL_HEART.height, full: SMALL_HEART, empty: hollow(SMALL_HEART) },
} as const

export const drawIcon = (icon: Bitmap) => (buffer: PixelBuffer) => drawBitmap(buffer, icon, 0, 0)

export const BOOT = bitmap(
  '.eeeee....',
  '.fGGef....',
  '.fGeef....',
  '.fGeef....',
  '.fGeeeff..',
  '.fGGGeeef.',
  '.feeeeeef.',
  '.ffffffff.',
)
export const USED_BOOT = recolor(BOOT, (color) => dim(color, 0.36))

export const STAR = bitmap(
  '...Y...',
  '...Y...',
  'YYYYYYy',
  '.YYYYy.',
  '..YYy..',
  '.YYyYy.',
  '.y...y.',
)

const EYE_SHAPES = {
  calm: bitmap(
    '...........',
    '...........',
    '..uuuuuuu..',
    'uuSSwnwSSuu',
    '..uSSnSSu..',
    '...uuuuu...',
    '...........',
  ),
  wary: bitmap(
    '...........',
    '..uvvvvvu..',
    '.uSSwwwSSu.',
    'uSSwnnnwSSu',
    '.uSSwnwSSu.',
    '..uuuuuuu..',
    '...........',
  ),
  scared: bitmap(
    '..VVVVVVV..',
    '.VSwwwwwSV.',
    'VSwwnnnwwSV',
    'VSwwnRnwwSV',
    'VSwwnnnwwSV',
    '.VSwwwwwSV.',
    '..VVVVVVV..',
  ),
  terror: bitmap(
    '..RRRRRRR..',
    '.RYYYYYYYR.',
    'RYRYYkYYRYR',
    'RYYYkkkYYYR',
    'RYRYYkYYRYR',
    '.RYYYYYYYR.',
    '..RRRRRRR..',
  ),
}

export const FEAR_SIZE = [64, 7] as const

/** Wskaźnik strachu: oko, które otwiera się coraz szerzej, i pasek kresek. */
export function drawFear(buffer: PixelBuffer, fear: number, max: number, time: number): void {
  const level = fear / max
  const terror = fear >= max
  const shake = terror ? Math.floor(time * 11) % 2 : 0
  const eye = terror ? EYE_SHAPES.terror : level >= 0.6 ? EYE_SHAPES.scared : level >= 0.3 ? EYE_SHAPES.wary : EYE_SHAPES.calm
  drawBitmap(buffer, eye, shake, 0)
  for (let i = 0; i < max; i++) {
    const x = 14 + i * 5
    const [body, edge] = terror ? [C.rose, C.red] : i / max >= 0.6 ? [C.pink, C.purple] : [C.purple, FEAR_EDGE]
    for (let dy = 0; dy < 7; dy++) {
      // Przy świecy strach rośnie po trochu, więc kreska napełnia się od dołu.
      const full = 7 - dy <= Math.ceil((fear - i) * 7)
      for (let dx = 0; dx < 4; dx++) buffer.set(x + dx, dy, full ? (dx === 3 || dy === 6 ? edge : body) : dx % 3 === 0 || dy % 6 === 0 ? C.night : C.black)
    }
  }
}

const FEAR_EDGE = dim(C.purple, 0.7)

const CANDLE = bitmap(
  '....k.....',
  '....k.....',
  '..IwIIi...',
  '..wwIIi...',
  '..wwIIi...',
  '..wIIIi...',
  '..wIIIij..',
  '..IIIIij..',
  '..IIIIi...',
  '..IIIii...',
  '..IIIii...',
  'xsSSSSssx.',
  '.xssssxx..',
)
const FLAMES = [
  bitmap('....O...', '....O...', '...OYO..', '..OYYO..', '..OYwYO.', '..OYwYO.', '..OYYYO.', '...OOO..'),
  bitmap('...O....', '...OO...', '...YYO..', '..OYYO..', '.OYwYO..', '.OYwYYO.', '..OYYO..', '...OOO..'),
  bitmap('........', '....O...', '...OYO..', '...OYO..', '..OYwYO.', '..OYwwO.', '..OYYYO.', '...OOO..'),
]

export const CANDLE_SIZE = [10, 21] as const

/** Świeca gracza: płonie albo tylko dymi. */
export function drawCandle(buffer: PixelBuffer, lit: boolean, time: number): void {
  drawBitmap(buffer, lit ? CANDLE : DEAD_CANDLE, 0, 8)
  if (lit) {
    drawBitmap(buffer, FLAMES[Math.floor(time * 8) % FLAMES.length], 0, 1)
    return
  }
  buffer.set(4, 8, C.rose)
  // Wijący się dym: pojedyncze piksele coraz dalej od knota.
  for (let i = 0; i < 7; i++) {
    const drift = Math.round(Math.sin(time * 3 - i * 0.9) * i * 0.35)
    if (hash2(i, Math.floor(time * 6)) > i * 0.09) buffer.set(4 + drift, 7 - i, i < 3 ? C.steel : C.greyMid)
  }
}

const DEAD_CANDLE = recolor(CANDLE, (color) => dim(color, 0.55))

export const ITEM_ICONS: Record<ItemKind, Bitmap> = {
  key: bitmap(
    '................',
    '.....kkkkkk.....',
    '....kYYYYyyk....',
    '...kYYkkkkyyk...',
    '...kYk....kyk...',
    '...kYk....kyk...',
    '...kYYkkkkyyk...',
    '....kYYYyyyk....',
    '.....kkYykk.....',
    '......kYyk......',
    '......kYyk......',
    '......kYykkk....',
    '......kYyyyk....',
    '......kYykk.....',
    '......kYyyyk....',
    '......kkkkkk....',
  ),
  daggers: bitmap(
    'kk............kk',
    'kwk..........kwk',
    'kwSk........kSwk',
    '.kwSk......kSwk.',
    '..kwSk....kSwk..',
    '...kwSk..kSwk...',
    '....kwSkkSwk....',
    '.....kwSSwk.....',
    '.....kSwwSk.....',
    '.kk.kSwkkwSk.kk.',
    '.kykSwk..kwSkyk.',
    '..kyyk....kyyk..',
    '...kyyk..kyyk...',
    '..kbkkk..kkkbk..',
    '.kbk........kbk.',
    '.kk..........kk.',
  ),
  pain: bitmap(
    '................',
    '.kkkkkkkkkkkkkk.',
    'kIIIIIIIIIIIIijk',
    'kjiiiiiiiiiiiijk',
    '.kkIIIIIIIIIikk.',
    '..kIIIRRRIIIik..',
    '..kIIRrIIRIIik..',
    '..kIRrIRRIRIik..',
    '..kIRIRIIRRIik..',
    '..kIRIIRRRIIik..',
    '..kRIIIIIIIIik..',
    '.kkIIIIIIIIIikk.',
    'kIIIIIIIIIIIIijk',
    'kjiiiiiiiiiiiijk',
    '.kkkkkkkkkkkkkk.',
    '................',
  ),
  death: bitmap(
    '................',
    '.kkkkkkkkkkkkkk.',
    'kIIIIIIIIIIIIijk',
    'kjiiiiiiiiiiiijk',
    '.kkIIvvvvIIikk..',
    '..kIvVVVVvIIik..',
    '..kvVVVVVVvIik..',
    '..kvVkVVkVvIik..',
    '..kvVkVVkVvIik..',
    '..kIvVVkVvIIik..',
    '..kIIvVVvIIIik..',
    '.kkIIvIvIvIIikk.',
    'kIIIIIIIIIIIIijk',
    'kjiiiiiiiiiiiijk',
    '.kkkkkkkkkkkkkk.',
    '................',
  ),
  healing: bitmap(
    '................',
    '.kkkkkkkkkkkkkk.',
    'kIIIIIIIIIIIIijk',
    'kjiiiiiiiiiiiijk',
    '.kkIeeIIeeIikk..',
    '..keGGeeGGeIik..',
    '..keGGGGGGeIik..',
    '..keGGGGGGeIik..',
    '..kIeGGGGeIIik..',
    '..kIIeGGeIIIik..',
    '..kIIIeeIIIIik..',
    '.kkIIIIIIIIIikk.',
    'kIIIIIIIIIIIIijk',
    'kjiiiiiiiiiiiijk',
    '.kkkkkkkkkkkkkk.',
    '................',
  ),
  sword: bitmap(
    '.............kkk',
    '............kwwk',
    '...........kwwSk',
    '..........kwwSk.',
    '.........kwwSk..',
    '........kwwSk...',
    '.......kwwSk....',
    '.kk...kwwSk.....',
    '.kyk.kwwSk......',
    '..kykwwSk.......',
    '...kyySk........',
    '...kgyyk........',
    '..kbkkgyk.......',
    '.kbk..kkk.......',
    'kyyk............',
    '.kk.............',
  ),
  wrecker: bitmap(
    '...........kkkkk',
    '......k...kwwwSk',
    '.....kSk.kwwOSk.',
    '.....kSSkwwOSSk.',
    '......kSwwOSSkkk',
    '.......kwOSSSSSk',
    '..k...kwOSSskkk.',
    '.kSk.kwOSSsk....',
    '.kSSkwOSSsSk....',
    '..kSwOSSskSSk...',
    '.kkkOSSskkkk....',
    'kYykYSsk........',
    '.kyyykk.........',
    '.kbkyyk.........',
    'kYbk.kk.........',
    '.kk.............',
  ),
  axe: bitmap(
    '......kkkk......',
    '.....kwwSSkkkk..',
    '....kwSSSSskBBk.',
    '...kwSSSSsskBbk.',
    '..kwSSSSSssBbk..',
    '..kwSSSSssBbkk..',
    '..kwSSSssBbksk..',
    '..kwSSskBbkssk..',
    '...kwSkBbk.kk...',
    '....kkBbk.......',
    '.....Bbk........',
    '....Bbk.........',
    '...Bbk..........',
    '..Bbk...........',
    '.kbk............',
    '.kk.............',
  ),
}

/** Pistolet Papuga: znak na panelu walki, gdy celuje i strzela. */
const PISTOL = bitmap(
  '....................',
  '...........kk.......',
  '..........kwwk......',
  'kkkkkkkkkkkSSkkk....',
  'kwwwwwwwwwwwwSSkbk..',
  'kSSSSSSSSSSSSSkbBbk.',
  'kkkkkkkkkkkkkkbbBbbk',
  '.kbBBBBBBBBBbbbBbbbk',
  '..kkkkkkkkYkkkbbBbbk',
  '.........kYk.kkbBbbk',
  '..........kYYk.kbBbk',
  '...........kk...kbbk',
  '................kYYk',
  '.................kk.',
)
export const drawPistol = (buffer: PixelBuffer) => drawCentered(buffer, PISTOL, buffer.width / 2, buffer.height / 2)

export const drawItemIcon = (item: ItemKind) => (buffer: PixelBuffer) =>
  drawCentered(buffer, ITEM_ICONS[item], buffer.width / 2, buffer.height / 2)

/** Znak udręki: mała czaszka przy imieniu przeklętego gracza. */
export const CURSE_MARK = bitmap('.VVVVV.', 'VVVVVVV', 'VkkVkkV', 'VkkVkkV', '.VVkVV.', '.V.V.V.')

/** Znaczki klątw przy graczu: kłódka, ślimak, złamany miecz, przekreślony zwój i duch w środku. */
export const HEX_MARKS = {
  lock: bitmap('..TTT..', '.T...T.', '.T...T.', 'TTTTTTT', 'TTTkTTT', 'TTTTTTT'),
  slow: bitmap('..yYy.Y', '.yYyYyY', '.YykyYG', '.yYyYyG', 'GGGGGGG', '.......'),
  disarm: bitmap('......O', '.....O.', '..O....', '.O.O...', 'OO.....', 'O.O....'),
  silence: bitmap('R.ccc.R', '.RcccR.', '.cRcRc.', '..cRc..', '.RcccR.', 'R.ccc.R'),
  possess: bitmap('..TTT..', '.TTTTT.', '.TkTkT.', '.TTTTT.', '.TTTTT.', '.T.T.T.'),
} as const

const GHOST_WEAPON = recolor(ITEM_ICONS.sword, () => dim(C.brown, 0.42))
/** Puste miejsce na broń: sam zarys miecza. */
export const drawGhostWeapon = (buffer: PixelBuffer) => drawCentered(buffer, GHOST_WEAPON, buffer.width / 2, buffer.height / 2)

const GHOST_KEY = recolor(ITEM_ICONS.key, () => dim(C.gold, 0.4))
/** Puste miejsce na klucz: sam jego zarys. */
export const drawGhostKey = (buffer: PixelBuffer) => drawCentered(buffer, GHOST_KEY, buffer.width / 2, buffer.height / 2)

const EXCLAMATION = [
  '...kkkkkk...',
  '..kAAAAAAk..',
  '.kAAAAAAAAk.',
  '.kAAAAAAAak.',
  '.kAAAAAAAak.',
  '.kAAAAAAAak.',
  '.kAAAAAAaak.',
  '..kAAAAAak..',
  '..kAAAAAak..',
  '..kAAAAAak..',
  '..kAAAAaak..',
  '...kAAAak...',
  '...kAAAak...',
  '...kAAAak...',
  '...kAAaak...',
  '....kkkk....',
  '....kkkk....',
  '...kAAAak...',
  '..kAAAAAak..',
  '..kAAAAAak..',
  '..kAAAaaak..',
  '...kaaaak...',
  '....kkkk....',
]
const paintMark = (light: string, dark: string): Bitmap =>
  enlarge(bitmap(...EXCLAMATION.map((row) => row.replaceAll('A', light).replaceAll('a', dark))))
const WARNING_MARKS = [paintMark('Y', 'y'), paintMark('R', 'r')] as const

export const WARNING_SIZE = [WARNING_MARKS[0].width, WARNING_MARKS[0].height] as const

/** Wykrzyknik ostrzegający przed zjawą: miga żółtym i czerwonym, a pod koniec coraz szybciej. */
export function drawWarning(buffer: PixelBuffer, time: number, length: number): void {
  const t = Math.min(1, time / length)
  const beat = Math.floor((t + t * t) * 9)
  if (((t + t * t) * 9) % 1 > 0.7) return
  drawBitmap(buffer, WARNING_MARKS[beat % 2], 0, 0)
}

/** Ramka okna „psiknięta" sprayem: jasna kreska z ubytkami, a pod nią cień. */
export function drawFrame(buffer: PixelBuffer, color: Color, seed: number): void {
  const right = buffer.width - 1
  const bottom = buffer.height - 1
  const shade = dim(color, 0.4)
  const paint = (x: number, y: number, inwardX: number, inwardY: number, i: number) => {
    const noise = hash2(i, seed)
    buffer.set(x, y, noise < 0.1 ? shade : color)
    if (noise > 0.45) buffer.set(x + inwardX, y + inwardY, shade)
  }
  for (let x = 1; x < right; x++) {
    paint(x, 0, 0, 1, x)
    paint(x, bottom, 0, -1, x + 5000)
  }
  for (let y = 1; y < bottom; y++) {
    paint(0, y, 1, 0, y + 10000)
    paint(right, y, -1, 0, y + 15000)
  }
}

const PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, 0]],
  2: [[-1, 1], [1, -1]],
  3: [[-1, 1], [0, 0], [1, -1]],
  4: [[-1, 1], [1, 1], [-1, -1], [1, -1]],
  5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]],
  6: [[-1, 1], [1, 1], [-1, 0], [1, 0], [-1, -1], [1, -1]],
}

export type DieOwner = 'bestia' | 'player' | MonsterKind

/** Każdy potwór ma własną kostkę: ze skóry, z nagrobnego kamienia, z kości, z żelaza, z kudłatej skóry, z żółtej łuski, ze skrzepłej krwi i z czarnych piór. */
const DICE: Record<DieOwner, { body: Ink; pip: Ink }> = {
  player: { body: { ...BONE, ramp: tones(5, '#6d6250', '#b9ab8d', '#efe4c6', '#ffffff'), grain: 0.6 }, pip: { ramp: [C.black] } },
  rat: { body: { ...LEATHER, ramp: tones(5, '#1c0d10', '#4a1f22', '#7a3531', '#a95a48'), grain: 0.8 }, pip: { ...GOLD, edge: undefined } },
  keeper: { body: { ...LEATHER, ramp: tones(5, '#120a1c', '#2c1a40', '#4a2c66', '#76428a'), grain: 0.8 }, pip: { ramp: tones(3, '#dba425', '#fbf236') } },
  swordsman: { body: { ...BONE, ramp: tones(5, '#3a3a34', '#6f6a58', '#a39a7e', '#cfc4ab'), grain: 0.8 }, pip: { ramp: tones(3, '#5a0f1e', '#96202f') } },
  axeman: { body: { ...IRON, ramp: tones(5, '#101014', '#2a2b33', '#474a55', '#747a86'), grain: 0.8 }, pip: { ramp: tones(3, '#d9434d', '#ff9a8a') } },
  bies: { body: { ...LEATHER, ramp: tones(5, '#170d10', '#33201f', '#553530', '#7d5a48'), grain: 1 }, pip: { ramp: tones(3, '#cdb98f', '#fff3d4') } },
  licho: { body: { ...BONE, ramp: tones(5, '#3a2f20', '#75654a', '#a8946c', '#d6c69c'), grain: 1 }, pip: { ramp: tones(3, '#7a1420', '#c22d2e') } },
  bestia: { body: { ...BONE, ramp: tones(5, '#20100a', '#5a3220', '#94583a', '#c98a5c'), grain: 1 }, pip: { ramp: tones(3, '#ffc52e', '#fff3b0') } },
  wapierz: { body: { ...LEATHER, ramp: tones(5, '#14060c', '#3a0d18', '#621624', '#8c2430'), grain: 0.9 }, pip: { ramp: tones(3, '#c9d6e6', '#ffffff') } },
  utopiec: { body: { ...BONE, ramp: tones(5, '#0a1a18', '#1f3d34', '#44695a', '#8aa88c'), grain: 1 }, pip: { ramp: tones(3, '#7fe6c0', '#f2fff0') } },
  zeber: { body: { ...LEATHER, ramp: tones(5, '#07080d', '#161a26', '#2b3346', '#556a84'), grain: 1 }, pip: { ramp: tones(3, '#f0949a', '#ffe0d8') } },
}

/** Kostka. `spin` to obrót w radianach (0 = leży płasko). Ścianka 0 to pudło: krzyżyk. */
export function drawDie(buffer: PixelBuffer, owner: DieOwner, face: number, spin: number): void {
  const { body, pip } = DICE[owner]
  const half = 12
  const at = { x: buffer.width / 2, y: buffer.height / 2 - 1, scale: 1, turn: spin }
  const plate = (b: Brush, r: number, ink: Ink, tilt: number) => {
    const c = r - 2.6
    b.poly([[-c, -r], [c, -r], [r, -c], [r, c], [c, r], [-c, r], [-r, c], [-r, -c]], ink, 0.1, tilt)
  }
  // Ciemniejszy bok wystaje spod spodu, więc kostka ma grubość.
  plate(new Brush(buffer, { ...at, y: at.y + 3, seed: 3, light: 0.5 }), half, body, -0.2)
  const b = new Brush(buffer, { ...at, seed: 3 })
  plate(b, half, body, -0.18)
  plate(b, half - 2, { ...body, edge: undefined }, 0.12)
  if (face === 0) {
    for (const s of [-1, 1]) b.line(-5, -5 * s, 5, 5 * s, 1.7, 1.7, { ramp: tones(3, '#8f8a92', '#ffffff'), edge: C.black }, 0)
    return
  }
  for (const [u, v] of PIPS[face]) {
    b.ellipse(u * 6, v * 6, 2.5, 2.5, PIT, 0)
    if (owner !== 'player') b.ellipse(u * 6, v * 6, 1.6, 1.6, pip, 0)
  }
}

export const SMALL_DIE = [28, 28] as const
/** Oczka na czworościennej kostce: trójkąt ma mało miejsca. */
const TRIANGLE_PIPS: Record<number, readonly (readonly [number, number])[]> = {
  1: [[0, -2.4]],
  2: [[-4, -5], [4, -5]],
  3: [[-4.4, -5.4], [4.4, -5.4], [0, 2.4]],
  4: [[-5.4, -5.8], [5.4, -5.8], [0, 4.4], [0, -2.4]],
}

/** Czworościenna kostka: złoty trójkąt Kmicica albo widmowy Czarnej damy; też się turla. 0 to pudło. */
export function drawSmallDie(buffer: PixelBuffer, face: number, spin: number, ghostly = false): void {
  const at = { x: buffer.width / 2, y: buffer.height / 2 + 2.5, scale: 1, turn: spin }
  const metal = ghostly ? tones(8, '#16202e', '#3b566e', '#6f9fb8', '#b4dfea', '#f2fdff') : tones(8, '#3f2408', '#8a5a1c', '#dba425', '#f7d85a', '#fff3b8')
  const gold: Ink = { ramp: metal, edge: C.black, grain: 0.8 }
  const plate = (b: Brush, r: number, ink: Ink, tilt: number) => b.poly([[-r, -r * 0.72], [r, -r * 0.72], [0, r]], ink, 0.1, tilt)
  plate(new Brush(buffer, { ...at, y: at.y + 2.4, seed: 5, light: 0.45 }), 12.6, gold, -0.2)
  const b = new Brush(buffer, { ...at, seed: 5 })
  plate(b, 12.6, gold, -0.12)
  b.poly([[0, 12], [12, -8.8], [0, -3]], { ...gold, edge: undefined }, 0.1, 0.22)
  if (face === 0) for (const s of [-1, 1]) b.line(-3.6, -3 - 3.6 * s, 3.6, -3 + 3.6 * s, 1.3, 1.3, { ramp: tones(3, '#5a1422', '#c23a48'), edge: C.black }, 0)
  else for (const [u, v] of TRIANGLE_PIPS[face]) b.ellipse(u, v, 1.9, 1.9, PIT, 0)
}

/** Maska spawalnicza zamiast świecy: pies spawacz nie zdejmuje jej nigdy. */
export function drawMask(buffer: PixelBuffer, time: number): void {
  const { width, height } = buffer
  const midX = (width - 1) / 2
  const half = Math.min(midX, 5)
  const tall = half * 2.4
  const top = Math.round((height - tall) / 2)
  const spark = Math.floor(time * 9) % 7 === 0
  for (let y = 0; y <= tall; y++) {
    const along = y / tall
    const wide = half * (along < 0.15 ? 0.7 : along < 0.65 ? 1 : 1 - (along - 0.65) * 1.3)
    for (let x = 0; x < width; x++) {
      const across = Math.abs(x - midX)
      if (across > wide) continue
      const glass = along > 0.3 && along < 0.52 && across < half * 0.72
      buffer.set(x, top + y, glass ? (spark ? C.white : C.greenLight) : across > wide - 1 ? C.night : x < midX ? C.greyDark : C.greyMid)
    }
  }
}

/** Żółte ślepie zamiast świecy: bestia widzi w ciemności. */
export function drawBeastEye(buffer: PixelBuffer, time: number): void {
  const { width, height } = buffer
  const [midX, midY] = [(width - 1) / 2, height / 2]
  const open = time % 4 > 3.85 ? 0.15 : 1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const across = Math.abs(x - midX) / (width / 2)
      const tall = 4.6 * (1 - across * across) * open
      const far = Math.abs(y - midY)
      if (far > tall + 1.2) continue
      buffer.set(x, y, far > tall ? C.black : Math.abs(x - midX) < 0.8 ? C.black : far < tall * 0.5 ? C.yellow : C.orange)
    }
  }
}

/** Dziura na wylot: znak na miejscu, którego przebita dłoń już nie obsłuży. */
export function drawHole(buffer: PixelBuffer): void {
  const [midX, midY] = [(buffer.width - 1) / 2, (buffer.height - 1) / 2]
  for (let y = 0; y < buffer.height; y++) {
    for (let x = 0; x < buffer.width; x++) {
      const far = Math.hypot(x - midX, y - midY) + hash2(x, y) * 0.9
      const drip = (x === Math.round(midX) - 2 && y > midY && y < midY + 8) || (x === Math.round(midX) + 2 && y > midY && y < midY + 6)
      if (far < 3) buffer.set(x, y, C.black)
      else if (far < 5.4 || drip) buffer.set(x, y, hash2(x, y + 9) < 0.35 ? C.rose : C.red)
    }
  }
}

/** Szabla w świeczniku: tak HUD pokazuje, że Kmicic odłożył świecę. */
export function drawSecondSword(buffer: PixelBuffer): void {
  const { width, height } = buffer
  const middle = width >> 1
  for (let y = 1; y < height - 6; y++) {
    const bend = Math.round(((height - 6 - y) / height) ** 2 * 4)
    buffer.set(middle - 1 + bend, y, STEEL_LIGHT)
    buffer.set(middle + bend, y, STEEL_SHADE)
  }
  for (let x = middle - 4; x <= middle + 3; x++) buffer.set(x, height - 6, C.yellow)
  for (let y = height - 5; y < height - 1; y++) for (const x of [middle - 1, middle]) buffer.set(x, y, C.brownLight)
  buffer.set(middle + 3, height - 5, C.gold)
  buffer.set(middle + 2, height - 3, C.gold)
  for (const x of [middle - 1, middle]) buffer.set(x, height - 1, C.yellow)
}
const [STEEL_SHADE, STEEL_LIGHT] = tones(2, '#76889b', '#f2f8ff')

/** Klawisz uniku; wciśnięty chowa się w obudowie (sama litera jest tekstem na wierzchu). */
export function drawKeycap(buffer: PixelBuffer, letter: string, color: Color, pressed: boolean): void {
  const { width, height } = buffer
  const bright = dim(color, 0.85)
  const box = (inset: number, bottom: number, paint: (x: number, y: number) => Color) => {
    for (let y = inset; y < height - bottom; y++) {
      for (let x = inset; x < width - inset; x++) {
        const corner = (x === inset || x === width - 1 - inset) && (y === inset || y === height - 1 - bottom)
        if (!corner) buffer.set(x, y, paint(x, y))
      }
    }
  }
  box(0, 0, () => bright)
  box(1, 1, () => CAP_SIDE)
  const sunk = pressed ? 2 : 0
  box(1 + sunk, 4 - sunk, (x, y) => (y === 1 + sunk || x === 1 + sunk ? CAP[3] : CAP[2]))
  box(3 + sunk, 6 - sunk, (x, y) => CAP[hash2(x + y * 41, 61) < 0.12 ? 1 : 0])
  LETTERS[letter]?.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === '#') buffer.set(((width - row.length) >> 1) + x, 7 + sunk + y, C.white)
    }
  })
}

/** Grube litery na klawisze uników: czcionka gry rysuje V prawie tak samo jak Y. */
const LETTERS: Record<string, readonly string[]> = {
  Z: ['########', '########', '.....##.', '....##..', '...##...', '..##....', '.##.....', '########', '########'],
  X: ['##....##', '##....##', '.##..##.', '..####..', '...##...', '..####..', '.##..##.', '##....##', '##....##'],
  C: ['.######.', '########', '##....##', '##......', '##......', '##......', '##....##', '########', '.######.'],
  V: ['##....##', '##....##', '##....##', '##....##', '.##..##.', '.##..##.', '..####..', '..####..', '...##...'],
  B: ['#######.', '##....##', '##....##', '##....##', '#######.', '##....##', '##....##', '##....##', '#######.'],
}

const CAP_SIDE = tones(2, '#0f0f15', '#0f0f15')[0]
const CAP = tones(4, '#15151b', '#22222b', '#33333d', '#5a5a68')

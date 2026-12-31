import { useEffect, useRef } from 'react'
import { tones } from '../render/palette.ts'
import type { PixelBuffer } from '../render/spray.ts'
import { PixelCanvas } from './PixelCanvas.tsx'

const bronze = tones(16, '#501807', '#b34812', '#ffab3a', '#fff6a6')

// Cztery ściany grotu obracają się wokół osi X. Sam czubek pozostaje w miejscu.
function drawArrow(buffer: PixelBuffer, time: number) {
  const phase = time * 2.8
  for (let side = 0; side < 4; side++) {
    const angle = phase + side * Math.PI / 2
    const a = Math.sin(angle)
    const b = Math.cos(angle)
    if (b <= a) continue
    const light = 7 - 5 * (a + b)
    for (let x = 0; x < 26; x++) {
      const radius = (26 - x) * 0.46
      for (let y = Math.ceil(a * radius); y < b * radius; y++) {
        const f = (y / radius - a) / (b - a)
        const back = 1 + 8 * (1 - Math.abs(2 * f - 1))
        if (x < back) continue
        const shade = x < back + 1 ? 4 : y < a * radius + 1 ? 15 : light + f * 2
        buffer.set(x, 12 + y, bronze[Math.round(shade)])
      }
    }
  }
}

export function Arrowhead() {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return <PixelCanvas width={26} height={25} className="title__arrow" draw={drawArrow} fps={still ? 0 : 24} />
}

// Jedna komórka to jeden piksel kursora, nawet przy skalowaniu SVG.
const rock = ['#140f0c', '#443d36', '#776e61', '#aca392', '#d9cfb8', '#fff7de']
const pointer = [
  '000',
  '055000',
  '054555000',
  '.05344555000',
  '.05433444555000',
  '..0542333344455000',
  '..05212333331111000',
  '..054323211055554420',
  '...054321054444344320',
  '...0542105444333333210',
  '....052054433333111320',
  '....0510543211330000210',
  '....0105430000230000210',
  '.....004430000230001320',
  '......05432001132333420',
  '......04443233311334210',
  '.......0433433100233210',
  '.......014433211123210',
  '........0122343433200',
  '.........00043434210',
  '...........043243210',
  '...........043042020',
  '...........042032020',
  '...........032021010',
  '...........01001000',
  '............00000',
]
const stone = rock.map((fill, index) => {
  const d = pointer.map((row, y) => Array.from(row, (pixel, x) =>
    pixel === String(index) ? `M${x} ${y}h1v1h-1z` : '',
  ).join('')).join('')
  return <path key={fill} fill={fill} d={d} />
})

export function StoneCursor() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const cursor = ref.current!
    const hide = () => { cursor.hidden = true }
    const move = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return hide()
      cursor.hidden = false
      cursor.style.transform = `translate3d(${event.clientX}px, ${event.clientY}px, 0)`
    }
    window.addEventListener('pointermove', move)
    document.documentElement.addEventListener('pointerleave', hide)
    window.addEventListener('blur', hide)
    return () => {
      window.removeEventListener('pointermove', move)
      document.documentElement.removeEventListener('pointerleave', hide)
      window.removeEventListener('blur', hide)
    }
  }, [])

  return (
    <div ref={ref} className="stone-cursor" hidden aria-hidden="true">
      <svg viewBox="0 0 23 26" shapeRendering="crispEdges">
        {stone}
        <path className="stone-cursor__eyes" fill="#ffda74" d="M11 13h2v1h-2zM17 12h2v1h-2z" />
      </svg>
    </div>
  )
}

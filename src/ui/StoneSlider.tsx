import { tones } from '../render/palette.ts'
import { hash2, type PixelBuffer } from '../render/spray.ts'
import { PixelCanvas } from './PixelCanvas.tsx'

const granite = tones(16, '#0c0907', '#39312c', '#786956', '#b6a58a', '#f4e3bf')

// Przekrój kanału. Górna krawędź rzuca cień, dolny skos łapie światło.
const profile = [11, 8, 7, 5, 2, 0, 0, 0, 1, 2, 4, 10, 8, 6, 4, 2]

function drawChannel(buffer: PixelBuffer) {
  for (let x = 0; x < buffer.width; x++) {
    const end = Math.min(x, buffer.width - 1 - x)
    const chip = hash2(x >> 2, 79)
    const top = Math.max(0, 4 - end) + (chip < 0.13 ? 1 : 0)
    const bottom = profile.length - Math.max(0, 4 - end) - (chip > 0.84 ? 1 : 0)
    for (let y = top; y < bottom; y++) {
      const grain = hash2(x, y) + hash2(x >> 2, y >> 1) - 1
      const rim = y === top || y === bottom - 1
      const depth = end < 5 ? 7 : profile[y]
      const light = rim ? (y === top ? 11 : 2) : depth
      const shade = Math.round(light + grain * (light < 3 ? 1.5 : 4))
      buffer.set(x, y, granite[Math.max(0, shade)])
    }
  }
}

interface Props {
  testId: string
  limits: { readonly min: number; readonly max: number; readonly step: number }
  value: number
  onChange: (value: number) => void
}

export function StoneSlider({ testId, limits, value, onChange }: Props) {
  return (
    <span className="stone-slider">
      <PixelCanvas width={388} height={profile.length} draw={drawChannel} />
      <input
        type="range"
        tabIndex={-1}
        {...limits}
        value={value}
        data-testid={testId}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </span>
  )
}

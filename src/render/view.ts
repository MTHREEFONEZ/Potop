import { blend, type Color } from './palette.ts'
import type { Surface } from './spray.ts'

/**
 * Widok 3D przed trafieniem na ekran. Dla każdego piksela pamięta, jaką
 * powierzchnię w nim widać i jak jest daleko: dzięki temu karta graficzna wie, co
 * oświetlić, a obiekty chowają się za murami i łukami. Osobno leżą narysowane
 * obiekty. Przechylony widok jest większy niż ekran, więc współrzędne mogą być ujemne.
 */
export class View implements Surface {
  minX = 0
  maxX = 0
  minY = 0
  maxY = 0
  width = 0
  height = 0
  /** Pary: odległość i numer powierzchni. Kolumna po kolumnie, bo tak je wypełniamy. */
  surfaces = new Float32Array(0)
  /** Obiekty: wiersz po wierszu, 0 = pusto. */
  objects = new Uint32Array(0)

  /** Ustala obszar widoku na tę klatkę. */
  frame(width: number, height: number, roll: number): void {
    const cos = Math.abs(Math.cos(roll))
    const sin = Math.abs(Math.sin(roll))
    const halfX = (cos * width + sin * height) / 2
    const halfY = (sin * width + cos * height) / 2
    this.minX = Math.floor(width / 2 - halfX)
    this.maxX = Math.ceil(width / 2 + halfX)
    this.minY = Math.floor(height / 2 - halfY)
    this.maxY = Math.ceil(height / 2 + halfY)
    this.width = this.maxX - this.minX
    this.height = this.maxY - this.minY
    const size = this.width * this.height
    if (this.objects.length < size) {
      this.surfaces = new Float32Array(size * 2)
      this.objects = new Uint32Array(size)
    } else {
      this.objects.fill(0, 0, size)
    }
  }

  private has(x: number, y: number): boolean {
    return x >= this.minX && x < this.maxX && y >= this.minY && y < this.maxY
  }

  /** Miejsce kolumny w `surfaces`: od niego idą kolejne wiersze. */
  column(x: number): number {
    return (x - this.minX) * this.height * 2
  }

  set(x: number, y: number, color: Color): void {
    if (!this.has(x, y)) return
    const i = (y - this.minY) * this.width + x - this.minX
    this.objects[i] = color >>> 24 === 255 ? color : blend(this.objects[i], color)
  }

  /** Czy coś w odległości `z` widać w tym miejscu, czy zasłania je mur. */
  isOpen(x: number, y: number, z: number): boolean {
    return this.has(x, y) && z <= this.surfaces[this.column(x) + (y - this.minY) * 2]
  }
}

/** Największy bok widoku przy dowolnym przechyleniu ekranu o tych wymiarach. */
export const largestView = (width: number, height: number): number => Math.ceil(Math.sqrt(width * width + height * height)) + 3

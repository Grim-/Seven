import { BrushShapeDef, brushHash, type BrushCursorStyle } from '../types'
import { registerBrushShape } from '../registry'

/**
 * Organic noise-warped blob brush — breaks up geometric edges automatically so painting
 * meadows, forests, coastlines, and snowbanks feels hand-sculpted.
 */
export class OrganicBlobBrush extends BrushShapeDef {
  readonly id = 'organic'
  readonly label = 'Organic'
  readonly icon = 'Sparkles'
  readonly order = 40

  distanceAt(nx: number, ny: number, radius: number, col: number, row: number, seed: number): number {
    const base = Math.hypot(nx, ny) / radius
    const wobble = ((brushHash(Math.floor(col / 2), Math.floor(row / 2), seed + 9173) % 1000) / 1000 - 0.5) * 0.45
    return base + wobble
  }

  override cursorStyle(sizePx: number): BrushCursorStyle {
    return { borderRadius: sizePx > 32 ? '42% 58% 53% 47% / 48% 44% 56% 52%' : '0px', clipPath: 'none' }
  }
}

registerBrushShape(new OrganicBlobBrush())

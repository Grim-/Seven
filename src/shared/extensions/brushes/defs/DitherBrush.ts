import { BrushShapeDef, type BrushCursorStyle } from '../types'
import { registerBrushShape } from '../registry'

/**
 * Checkerboard 50/50 dither brush — classic pixel-art terrain transition and mosaic tile pattern.
 */
export class DitherBrush extends BrushShapeDef {
  readonly id = 'dither'
  readonly label = 'Checker'
  readonly icon = 'Grid2x2'
  readonly order = 55

  distanceAt(nx: number, ny: number, radius: number, col: number, row: number, seed: number): number {
    const d = Math.hypot(nx, ny) / radius
    if (d > 1) return d
    if (radius <= 0.6) return d
    return ((col + row + seed) & 1) === 0 ? d : 2
  }

  override cursorStyle(sizePx: number): BrushCursorStyle {
    return { borderRadius: sizePx > 32 ? '9999px' : '0px', clipPath: 'none' }
  }
}

registerBrushShape(new DitherBrush())

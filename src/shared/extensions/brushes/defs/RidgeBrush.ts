import { BrushShapeDef, brushHash, type BrushCursorStyle } from '../types'
import { registerBrushShape } from '../registry'

/**
 * Diagonal spine / cliff brush — narrow angled ridge with subtle organic width variation for
 * mountain spines, cliff bands, sandbars, and riverbanks.
 */
export class RidgeBrush extends BrushShapeDef {
  readonly id = 'ridge'
  readonly label = 'Ridge'
  readonly icon = 'Mountain'
  readonly order = 60

  distanceAt(nx: number, ny: number, radius: number, col: number, row: number, seed: number): number {
    if (radius <= 0.6) return Math.hypot(nx, ny) / radius
    const invSqrt2 = Math.SQRT1_2
    const along = ((nx - ny) * invSqrt2) / radius
    const wobble = ((brushHash(col, row, seed + 3319) % 1000) / 1000 - 0.5) * 0.24
    const acrossBand = Math.max(0.55, radius * 0.36)
    const across = ((nx + ny) * invSqrt2) / acrossBand + wobble
    return Math.hypot(along, across)
  }

  override cursorStyle(sizePx: number): BrushCursorStyle {
    return {
      borderRadius: '0px',
      clipPath: sizePx > 32 ? 'polygon(68% 0%, 100% 0%, 100% 32%, 32% 100%, 0% 100%, 0% 68%)' : 'none'
    }
  }
}

registerBrushShape(new RidgeBrush())

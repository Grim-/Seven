import { BrushShapeDef, type BrushCursorStyle } from '../types'
import { registerBrushShape } from '../registry'

/**
 * Orthogonal `+` cross brush — crisp axis-aligned arms for plazas, intersections, ruins, and pillars.
 */
export class CrossBrush extends BrushShapeDef {
  readonly id = 'cross'
  readonly label = 'Cross'
  readonly icon = 'Plus'
  readonly order = 65

  distanceAt(nx: number, ny: number, radius: number): number {
    const ax = Math.abs(nx)
    const ay = Math.abs(ny)
    const outer = Math.max(ax, ay) / radius
    if (outer > 1) return outer
    const arm = Math.max(0.55, radius * 0.34)
    if (Math.min(ax, ay) > arm) return 2
    return outer
  }

  override cursorStyle(sizePx: number): BrushCursorStyle {
    return {
      borderRadius: '0px',
      clipPath:
        sizePx > 32
          ? 'polygon(33% 0%, 67% 0%, 67% 33%, 100% 33%, 100% 67%, 67% 67%, 67% 100%, 33% 100%, 33% 67%, 0% 67%, 0% 33%, 33% 33%)'
          : 'none'
    }
  }
}

registerBrushShape(new CrossBrush())

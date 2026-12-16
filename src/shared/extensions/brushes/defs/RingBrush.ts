import { BrushShapeDef, type BrushCursorStyle } from '../types'
import { registerBrushShape } from '../registry'

/** Hollow ring brush — ideal for crater rims, moat outlines, amphitheaters, and circular walls. */
export class RingBrush extends BrushShapeDef {
  readonly id = 'ring'
  readonly label = 'Ring'
  readonly icon = 'Target'
  readonly order = 50

  distanceAt(nx: number, ny: number, radius: number): number {
    const d = Math.hypot(nx, ny) / radius
    if (radius > 1.5 && d < 0.55) return 2 // hollow center
    return d
  }

  override cursorStyle(sizePx: number): BrushCursorStyle {
    return { borderRadius: sizePx > 32 ? '9999px' : '0px', clipPath: 'none' }
  }
}

registerBrushShape(new RingBrush())

import { BrushShapeDef, type BrushCursorStyle } from '../types'
import { registerBrushShape } from '../registry'

export class CircleBrush extends BrushShapeDef {
  readonly id = 'circle'
  readonly label = 'Circle'
  readonly icon = 'Circle'
  readonly order = 10

  distanceAt(nx: number, ny: number, radius: number): number {
    return Math.hypot(nx, ny) / radius
  }

  override cursorStyle(sizePx: number): BrushCursorStyle {
    return { borderRadius: sizePx > 32 ? '9999px' : '0px', clipPath: 'none' }
  }
}

registerBrushShape(new CircleBrush())

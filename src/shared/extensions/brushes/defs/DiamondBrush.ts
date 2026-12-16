import { BrushShapeDef, type BrushCursorStyle } from '../types'
import { registerBrushShape } from '../registry'

export class DiamondBrush extends BrushShapeDef {
  readonly id = 'diamond'
  readonly label = 'Diamond'
  readonly icon = 'Diamond'
  readonly order = 30

  distanceAt(nx: number, ny: number, radius: number): number {
    return (Math.abs(nx) + Math.abs(ny)) / radius
  }

  override cursorStyle(sizePx: number): BrushCursorStyle {
    return {
      borderRadius: '0px',
      clipPath: sizePx > 32 ? 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)' : 'none'
    }
  }
}

registerBrushShape(new DiamondBrush())

import { BrushShapeDef } from '../types'
import { registerBrushShape } from '../registry'

export class SquareBrush extends BrushShapeDef {
  readonly id = 'square'
  readonly label = 'Square'
  readonly icon = 'Square'
  readonly order = 20

  distanceAt(nx: number, ny: number, radius: number): number {
    return Math.max(Math.abs(nx), Math.abs(ny)) / radius
  }
}

registerBrushShape(new SquareBrush())

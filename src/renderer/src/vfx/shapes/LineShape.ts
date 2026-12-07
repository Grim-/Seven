import { registerSpawnShape, type ShapeSampleContext, type SpawnShape } from './registry'

export class LineShape implements SpawnShape {
  readonly kind = 'line'
  sample({ origin, scale, shape }: ShapeSampleContext) {
    const w = (shape.width ?? 54) * scale
    const offset = (Math.random() - 0.5) * w
    return { x: origin.x + offset, y: origin.y - offset * 0.45 }
  }
}

registerSpawnShape(new LineShape())

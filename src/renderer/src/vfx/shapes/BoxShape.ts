import { registerSpawnShape, type ShapeSampleContext, type SpawnShape } from './registry'

export class BoxShape implements SpawnShape {
  readonly kind = 'box'
  sample({ origin, scale, shape }: ShapeSampleContext) {
    const w = (shape.width ?? 60) * scale
    const h = (shape.height ?? 60) * scale
    return {
      x: origin.x + (Math.random() - 0.5) * w,
      y: origin.y + (Math.random() - 0.5) * h
    }
  }
}

registerSpawnShape(new BoxShape())

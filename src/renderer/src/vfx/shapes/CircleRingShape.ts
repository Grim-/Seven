import { registerSpawnShape, type ShapeSampleContext, type SpawnShape } from './registry'

export class CircleRingShape implements SpawnShape {
  readonly kind = 'circle_ring'
  sample({ origin, scale, shape }: ShapeSampleContext) {
    const outer = (shape.radius ?? 16) * scale
    const inner = (shape.innerRadius ?? 0) * scale
    const angle = Math.random() * Math.PI * 2
    const r = inner + Math.sqrt(Math.random()) * Math.max(0, outer - inner)
    return {
      x: origin.x + Math.cos(angle) * r,
      y: origin.y + Math.sin(angle) * r
    }
  }
}

registerSpawnShape(new CircleRingShape())

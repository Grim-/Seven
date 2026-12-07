import { registerSpawnShape, type ShapeSampleContext, type SpawnShape } from './registry'

export class PointShape implements SpawnShape {
  readonly kind = 'point'
  sample({ origin }: ShapeSampleContext) {
    return { x: origin.x, y: origin.y }
  }
}

registerSpawnShape(new PointShape())

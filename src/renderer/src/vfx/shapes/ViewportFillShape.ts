import { registerSpawnShape, type ShapeSampleContext, type SpawnShape } from './registry'

export class ViewportFillShape implements SpawnShape {
  readonly kind = 'viewport_fill'
  sample({ viewportWidth, viewportHeight }: ShapeSampleContext) {
    return {
      x: Math.random() * viewportWidth,
      y: Math.random() * viewportHeight
    }
  }
}

registerSpawnShape(new ViewportFillShape())

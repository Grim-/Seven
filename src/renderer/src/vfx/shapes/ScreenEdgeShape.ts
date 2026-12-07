import { registerSpawnShape, type ShapeSampleContext, type SpawnShape } from './registry'

export class ScreenEdgeShape implements SpawnShape {
  readonly kind = 'screen_edge'
  sample({ viewportWidth, viewportHeight, shape }: ShapeSampleContext) {
    const edge = shape.edge ?? 'top'
    if (edge === 'bottom') {
      return { x: Math.random() * viewportWidth, y: viewportHeight + 12 }
    }
    if (edge === 'left') {
      return { x: -12, y: Math.random() * viewportHeight }
    }
    if (edge === 'right') {
      return { x: viewportWidth + 12, y: Math.random() * viewportHeight }
    }
    return { x: Math.random() * (viewportWidth * 1.25) - viewportWidth * 0.05, y: -16 }
  }
}

registerSpawnShape(new ScreenEdgeShape())

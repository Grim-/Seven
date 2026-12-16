import { registerSpawnShape, VfxSpawnShapeDef, type ShapeSampleContext } from './registry'

export class ViewportFillShape extends VfxSpawnShapeDef {
  readonly id = 'viewport_fill'
  readonly label = 'Full Viewport'
  readonly group = 'Viewport'
  readonly icon = 'Maximize2'
  readonly description = 'Fill the entire visible viewport (fog, fireflies, dust motes)'
  readonly order = 90
  readonly params = []
  readonly defaultParams = {}

  sample({ viewportWidth, viewportHeight }: ShapeSampleContext) {
    return {
      x: Math.random() * viewportWidth,
      y: Math.random() * viewportHeight
    }
  }
}

registerSpawnShape(new ViewportFillShape(), 'builtin')

import { registerSpawnShape, VfxSpawnShapeDef, type ShapeSampleContext } from './registry'

export class PointShape extends VfxSpawnShapeDef {
  readonly id = 'point'
  readonly label = 'Point'
  readonly group = 'Emitter Volume'
  readonly icon = 'Crosshair'
  readonly description = 'Emit from a single origin point'
  readonly order = 10
  readonly params = []
  readonly defaultParams = {}

  sample({ origin }: ShapeSampleContext) {
    return { x: origin.x, y: origin.y }
  }
}

registerSpawnShape(new PointShape(), 'builtin')

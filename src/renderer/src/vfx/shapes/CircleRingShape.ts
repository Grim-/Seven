import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { registerSpawnShape, VfxSpawnShapeDef, type ShapeSampleContext } from './registry'

export class CircleRingShape extends VfxSpawnShapeDef {
  readonly id = 'circle_ring'
  readonly label = 'Circle / Ring'
  readonly group = 'Emitter Volume'
  readonly icon = 'Circle'
  readonly description = 'Radial disc or hollow ring around origin'
  readonly order = 20
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'radius', label: 'Outer Radius', min: 1, max: 400, step: 2, unit: 'px', default: 28 },
    { kind: 'number', id: 'innerRadius', label: 'Inner Radius', min: 0, max: 400, step: 2, unit: 'px', default: 0 }
  ]
  readonly defaultParams = { radius: 28, innerRadius: 0 }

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

registerSpawnShape(new CircleRingShape(), 'builtin')

import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { registerSpawnShape, VfxSpawnShapeDef, type ShapeSampleContext } from './registry'

export class BoxShape extends VfxSpawnShapeDef {
  readonly id = 'box'
  readonly label = 'Box'
  readonly group = 'Emitter Volume'
  readonly icon = 'Square'
  readonly description = 'Rectangular spawn region around origin'
  readonly order = 30
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'vec2',
      id: 'size',
      label: 'Box Size',
      keys: ['width', 'height'],
      labels: ['W', 'H'],
      min: 2,
      max: 800,
      step: 4,
      unit: 'px',
      proportional: true,
      default: [60, 60]
    }
  ]
  readonly defaultParams = { width: 60, height: 60 }

  sample({ origin, scale, shape }: ShapeSampleContext) {
    const w = (shape.width ?? 60) * scale
    const h = (shape.height ?? 60) * scale
    return {
      x: origin.x + (Math.random() - 0.5) * w,
      y: origin.y + (Math.random() - 0.5) * h
    }
  }
}

registerSpawnShape(new BoxShape(), 'builtin')

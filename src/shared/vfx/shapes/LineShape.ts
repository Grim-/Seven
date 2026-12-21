import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { registerSpawnShape, VfxSpawnShapeDef, type ShapeSampleContext } from './registry'

export class LineShape extends VfxSpawnShapeDef {
  readonly id = 'line'
  readonly label = 'Line'
  readonly group = 'Emitter Volume'
  readonly icon = 'Minus'
  readonly description = 'Linear segment along emitter width'
  readonly order = 40
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'number', id: 'width', label: 'Length', min: 4, max: 800, step: 4, unit: 'px', default: 54 }
  ]
  readonly defaultParams = { width: 54 }

  sample({ origin, scale, shape }: ShapeSampleContext) {
    const w = (shape.width ?? 54) * scale
    const offset = (Math.random() - 0.5) * w
    return { x: origin.x + offset, y: origin.y - offset * 0.45 }
  }
}

registerSpawnShape(new LineShape(), 'builtin')

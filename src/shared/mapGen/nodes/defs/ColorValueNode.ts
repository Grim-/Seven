import { numberValue } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ValueNodeDef } from '../kinds/ValueNodeDef'

export class ColorValueNode extends ValueNodeDef {
  readonly id = 'value_color'
  readonly label = 'Color'
  readonly icon = 'Palette'
  readonly order = 9
  readonly does = 'A colour as R, G, B, A, each 0–1.'
  readonly valueType = 'color'
  readonly value = numberValue('color', [0.5, 0.5, 0.5, 1])
  readonly span = { min: 0, max: 1, step: 0.01 }
}

registerMapNode(new ColorValueNode())

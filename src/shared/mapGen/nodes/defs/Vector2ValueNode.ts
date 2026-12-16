import { numberValue } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ANY_SPAN, ValueNodeDef } from '../kinds/ValueNodeDef'

export class Vector2ValueNode extends ValueNodeDef {
  readonly id = 'value_vec2'
  readonly label = 'Vector2'
  readonly order = 8
  readonly does = 'Two numbers as a pair: a size, an offset, a low–high range.'
  readonly valueType = 'vec2'
  readonly value = numberValue('vec2', [0, 0])
  readonly span = ANY_SPAN
}

registerMapNode(new Vector2ValueNode())

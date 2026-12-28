import { numberValue } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ANY_SPAN, ValueNodeDef } from '../kinds/ValueNodeDef'

export class NumberValueNode extends ValueNodeDef {
  readonly id = 'value_float'
  readonly label = 'Number'
  readonly icon = 'Hash'
  readonly order = 5
  readonly does = 'A plain number, any size, any sign.'
  readonly valueType = 'float'
  readonly value = numberValue('float', [1])
  readonly span = ANY_SPAN
}

registerMapNode(new NumberValueNode())

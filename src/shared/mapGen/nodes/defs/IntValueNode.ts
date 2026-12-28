import { numberValue } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ValueNodeDef } from '../kinds/ValueNodeDef'

export class IntValueNode extends ValueNodeDef {
  readonly id = 'value_int'
  readonly label = 'Int'
  readonly icon = 'Binary'
  readonly order = 6
  readonly does = 'A whole number: a count, a code, a radius in tiles.'
  readonly valueType = 'int'
  readonly value = numberValue('int', [0])
  readonly span = { min: -100, max: 100, step: 1 }
}

registerMapNode(new IntValueNode())

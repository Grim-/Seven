import { numberValue } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ValueNodeDef } from '../kinds/ValueNodeDef'

export class BoolValueNode extends ValueNodeDef {
  readonly id = 'value_bool'
  readonly label = 'Bool'
  readonly icon = 'ToggleLeft'
  readonly order = 7
  readonly does = 'On or off (1 or 0).'
  readonly valueType = 'bool'
  readonly value = numberValue('bool', [1])
}

registerMapNode(new BoolValueNode())

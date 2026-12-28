import { numberValue } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ValueNodeDef } from '../kinds/ValueNodeDef'

export class UnitValueNode extends ValueNodeDef {
  readonly id = 'value_unit'
  readonly label = '0–1'
  readonly icon = 'Percent'
  readonly order = 4
  readonly does = 'A share from 0 to 1: what amounts, strengths, thresholds and positions take.'
  readonly valueType = 'float'
  readonly value = numberValue('float', [0.5])
  readonly span = { min: 0, max: 1, step: 0.01 }
}

registerMapNode(new UnitValueNode())

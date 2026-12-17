import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { DecoratorNodeDef } from '../kinds/DecoratorNodeDef'

export class GateNode extends DecoratorNodeDef {
  readonly id = 'gate'
  readonly label = 'Gate / Guard'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Guards & Limits'
  readonly badge = 'GATE'
  readonly description = 'Allow flow through only if a flag, variable, or ECS component matches.'
  readonly icon = 'Lock'
  readonly order = 1000
  readonly defaultData = { flag: '', op: 'is_set', expected: '' }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'flag', label: 'Flag / Variable', kind: 'flag' },
    { key: 'expected', label: 'Expected Value', kind: 'text' },
    { key: 'requireComponent', label: 'Required ECS Component', kind: 'component' }
  ]

  getOutputs(): BoardPortSpec[] {
    return [
      { id: 'pass', label: 'Pass', tone: 'ok' },
      { id: 'blocked', label: 'Blocked', tone: 'alert' }
    ]
  }
}

registerBoardNode(new GateNode(), BUILTIN_BOARD_NODE_OWNER)

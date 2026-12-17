import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { DecoratorNodeDef } from '../kinds/DecoratorNodeDef'

export class RepeaterNode extends DecoratorNodeDef {
  readonly id = 'repeater'
  readonly label = 'Repeater / Loop'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Guards & Limits'
  readonly badge = 'LOOP'
  readonly description = 'Repeat a branch N times or while a flag remains set, then exit Done.'
  readonly icon = 'Repeat'
  readonly order = 1003
  readonly defaultData = { repeatCount: 2, whileFlag: '' }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'repeatCount', label: 'Repeat Count', kind: 'number' },
    { key: 'whileFlag', label: 'While Flag Set', kind: 'flag' }
  ]

  getOutputs(): BoardPortSpec[] {
    return [
      { id: 'body', label: 'Loop Body', tone: 'cyan' },
      { id: 'done', label: 'After Loop', tone: 'ok' }
    ]
  }
}

registerBoardNode(new RepeaterNode(), BUILTIN_BOARD_NODE_OWNER)

import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { DecoratorNodeDef } from '../kinds/DecoratorNodeDef'

export class OnceNode extends DecoratorNodeDef {
  readonly id = 'once'
  readonly label = 'Once (One-Shot)'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Guards & Limits'
  readonly badge = 'ONCE'
  readonly description = 'Run the child branch only once; subsequent visits take Already Ran.'
  readonly icon = 'Sparkles'
  readonly order = 1002
  readonly defaultData = { onceKey: '' }
  readonly exposable: readonly ExposableFieldSpec[] = [{ key: 'onceKey', label: 'Once Key', kind: 'flag' }]

  getOutputs(): BoardPortSpec[] {
    return [
      { id: 'first', label: 'First Time', tone: 'ok' },
      { id: 'already', label: 'Already Ran', tone: 'default' }
    ]
  }
}

registerBoardNode(new OnceNode(), BUILTIN_BOARD_NODE_OWNER)

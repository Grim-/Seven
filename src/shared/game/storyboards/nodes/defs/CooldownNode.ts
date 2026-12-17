import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode, type BoardPortSpec } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { DecoratorNodeDef } from '../kinds/DecoratorNodeDef'

export class CooldownNode extends DecoratorNodeDef {
  readonly id = 'cooldown'
  readonly label = 'Cooldown'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Guards & Limits'
  readonly badge = 'CD'
  readonly description = 'Prevent re-running until N in-world minutes have elapsed.'
  readonly icon = 'Clock'
  readonly order = 1008
  readonly defaultData = { cooldownKey: '', cooldownMinutes: 60 }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'cooldownKey', label: 'Cooldown Key', kind: 'flag' },
    { key: 'cooldownMinutes', label: 'Cooldown (Minutes)', kind: 'number' }
  ]

  getOutputs(): BoardPortSpec[] {
    return [
      { id: 'ready', label: 'Ready', tone: 'ok' },
      { id: 'cooling', label: 'On Cooldown', tone: 'alert' }
    ]
  }
}

registerBoardNode(new CooldownNode(), BUILTIN_BOARD_NODE_OWNER)

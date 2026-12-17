import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { DecoratorNodeDef } from '../kinds/DecoratorNodeDef'

export class ForceResultNode extends DecoratorNodeDef {
  readonly id = 'force_result'
  readonly label = 'Force Result'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Result Modifiers'
  readonly badge = 'FORCE'
  readonly description = 'Override child outcome upward as Pass or Fail inside composite trees.'
  readonly icon = 'Shield'
  readonly order = 1006
  readonly defaultData = { forceStatus: 'pass' }
}

registerBoardNode(new ForceResultNode(), BUILTIN_BOARD_NODE_OWNER)

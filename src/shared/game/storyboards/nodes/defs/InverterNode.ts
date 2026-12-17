import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { DecoratorNodeDef } from '../kinds/DecoratorNodeDef'

export class InverterNode extends DecoratorNodeDef {
  readonly id = 'inverter'
  readonly label = 'Inverter'
  readonly group = 'Flow & Logic'
  readonly subgroup = 'Result Modifiers'
  readonly badge = 'NOT'
  readonly description = 'Flip the child branch Pass ↔ Fail result inside Sequences/Selectors.'
  readonly icon = 'Shield'
  readonly order = 1001
}

registerBoardNode(new InverterNode(), BUILTIN_BOARD_NODE_OWNER)

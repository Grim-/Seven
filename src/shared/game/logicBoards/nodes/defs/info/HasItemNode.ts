import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { entityIdOf, strOf } from '../../read'

class HasItemNode extends LogicNodeDef {
  readonly id = 'logic_has_item'
  readonly label = 'Has Item'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'Package'
  readonly tone = 'accent' as const
  readonly description = 'True when the Target entity carries the specified catalog Item.'
  readonly order = 311
  readonly inputs = [
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('item', 'Item', 'item')
  ]
  readonly outputs = [dataOut('has', 'Has', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    const item = strOf(io.input('item'))
    return { has: numberValue('bool', [id && item && io.env.services.hasItem(id, item) ? 1 : 0]) }
  }
}

registerLogicNode(new HasItemNode(), 'builtin')

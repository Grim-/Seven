import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import type { GraphNodeResult } from '../../../../../graphTypes'
import { entityValue, groupOf } from '../../read'

class PickFromGroupNode extends LogicNodeDef {
  readonly id = 'logic_pick_from_group'
  readonly label = 'Pick From Group'
  readonly groupId = 'info'
  readonly subgroupId = 'groups'
  readonly icon = 'UserCheck'
  readonly tone = 'accent' as const
  readonly description = 'One member of a Group, picked at random, and the Group without them. An empty Group gives no one.'
  readonly order = 306
  readonly rolls = true
  readonly inputs = [dataIn('list', 'Group', 'entityList', { wireOnly: true })]
  readonly outputs = [dataOut('picked', 'Picked', 'entity'), dataOut('rest', 'The Rest', 'entityList')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const ids = groupOf(io.input('list'))
    const at = Math.floor(io.env.random() * ids.length)
    const rest = { kind: 'entityList' as const, ids: ids.filter((_, i) => i !== at) }
    return ids.length ? { picked: entityValue(io, ids[at]), rest } : { rest }
  }
}

registerLogicNode(new PickFromGroupNode(), 'builtin')

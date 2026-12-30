import { dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { CheckNodeDef } from '../../kinds/CheckNodeDef'
import { entityIdOf, groupOf } from '../../read'

class IsInGroupNode extends CheckNodeDef {
  protected readonly answer = 'is'
  readonly id = 'logic_is_in_group'
  readonly label = 'Is In Group'
  readonly groupId = 'info'
  readonly subgroupId = 'groups'
  readonly icon = 'Users'
  readonly tone = 'accent' as const
  readonly description = 'Runs Yes or No by whether Target is in a Group, such as the party. Is In gives the same answer as a Bool.'
  readonly order = 308
  readonly inputs = [execIn(), dataIn('target', 'Target', 'entity', { wireOnly: true }), dataIn('list', 'Group', 'entityList', { wireOnly: true })]
  readonly outputs = [execOut('yes', 'Yes'), execOut('no', 'No'), dataOut('is', 'Is In', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    return { is: numberValue('bool', [id && groupOf(io.input('list')).includes(id) ? 1 : 0]) }
  }
}

registerLogicNode(new IsInGroupNode(), 'builtin')

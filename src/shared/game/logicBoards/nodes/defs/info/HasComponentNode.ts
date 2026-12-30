import { dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { CheckNodeDef } from '../../kinds/CheckNodeDef'
import { entityIdOf, strOf } from '../../read'

class HasComponentNode extends CheckNodeDef {
  readonly id = 'logic_has_component'
  readonly label = 'Has Component'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'Boxes'
  readonly tone = 'accent' as const
  readonly description = 'Runs Yes or No by whether Target itself has Component. Has gives the same answer as a Bool.'
  readonly order = 310
  readonly conditions = ['hasComponent']
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('component', 'Component', 'component')
  ]
  readonly outputs = [execOut('yes', 'Yes'), execOut('no', 'No'), dataOut('has', 'Has', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    const comp = strOf(io.input('component'))
    return { has: numberValue('bool', [id && comp && io.env.services.hasComponent(id, comp) ? 1 : 0]) }
  }
}

registerLogicNode(new HasComponentNode(), 'builtin')

import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { entityIdOf, strOf } from '../../read'

class HasComponentNode extends LogicNodeDef {
  readonly id = 'logic_has_component'
  readonly label = 'Has Component'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'Boxes'
  readonly tone = 'accent' as const
  readonly description = 'Pure ECS check: true when the Target entity (or its carried items) has the named Component.'
  readonly order = 310
  readonly inputs = [
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('component', 'Component', 'component')
  ]
  readonly outputs = [dataOut('has', 'Has', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const id = entityIdOf(io.input('target'))
    const comp = strOf(io.input('component'))
    return { has: numberValue('bool', [id && comp && io.env.services.hasComponent(id, comp) ? 1 : 0]) }
  }
}

registerLogicNode(new HasComponentNode(), 'builtin')

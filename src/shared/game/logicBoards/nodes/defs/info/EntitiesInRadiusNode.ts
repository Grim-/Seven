import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf, strOf } from '../../read'

class EntitiesInRadiusNode extends LogicNodeDef {
  readonly id = 'logic_get_entities_radius'
  readonly label = 'Entities In Radius'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'Radar'
  readonly tone = 'accent' as const
  readonly description = 'Find all entities on a map within Radius tiles of Center (great for AoE traps & auras).'
  readonly order = 303
  readonly inputs = [
    dataIn('map', 'Map', 'mapRef', { optional: true }),
    dataIn('center', 'Center', 'vec2', { default: numberValue('vec2', [0, 0]) }),
    dataIn('radius', 'Radius', 'float', { default: numberValue('float', [3]), span: { min: 0.5, max: 50, step: 0.5 } })
  ]
  readonly outputs = [dataOut('entities', 'Entities', 'entityList')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const mapRef = strOf(io.input('map'), io.env.activeMapRef)
    const c = io.input('center')
    const center: [number, number] = [numOf(c, io.env.position[0], 0), numOf(c, io.env.position[1], 1)]
    const radius = numOf(io.input('radius'), 3)
    return { entities: io.env.services.getEntitiesInRadius(mapRef, center, radius) }
  }
}

registerLogicNode(new EntitiesInRadiusNode(), 'builtin')

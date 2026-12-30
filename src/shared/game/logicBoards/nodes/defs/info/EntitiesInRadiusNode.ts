import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf, strOf } from '../../read'

class EntitiesInRadiusNode extends LogicNodeDef {
  readonly id = 'logic_get_entities_radius'
  readonly label = 'Characters in Radius'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'Radar'
  readonly tone = 'accent' as const
  readonly description = 'Find everyone standing within Radius tiles of Center, or of where this happened (great for area traps & auras).'
  readonly order = 303
  readonly inputs = [
    dataIn('map', 'Map', 'mapRef', { optional: true, hint: 'Defaults to the current map when unwired' }),
    dataIn('layer', 'Map Layer', 'string', { optional: true, section: 'Map Layer', hint: 'Map layer id; left out, uses the map’s main layer' }),
    dataIn('center', 'Center', 'vec2', { optional: true, hint: 'The tile in the middle; left out, where this happened' }),
    dataIn('radius', 'Radius', 'float', { default: numberValue('float', [3]), span: { min: 0.5, max: 50, step: 0.5 }, hint: 'Search distance in tiles' })
  ]
  readonly outputs = [dataOut('entities', 'Found Group', 'entityList', 'Everyone standing inside the radius')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const mapRef = strOf(io.input('map'), io.env.activeMapRef)
    const c = io.input('center')
    const center: [number, number] = [numOf(c, io.env.position[0], 0), numOf(c, io.env.position[1], 1)]
    const radius = numOf(io.input('radius'), 3)
    return { entities: io.env.services.getEntitiesInRadius(mapRef, strOf(io.input('layer')), center, radius) }
  }
}

registerLogicNode(new EntitiesInRadiusNode(), 'builtin')

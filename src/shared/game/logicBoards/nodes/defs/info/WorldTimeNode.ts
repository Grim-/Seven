import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { strOf } from '../../read'

class WorldTimeNode extends LogicNodeDef {
  readonly id = 'logic_get_world_time'
  readonly label = 'World Time & Weather'
  readonly groupId = 'info'
  readonly subgroupId = 'world'
  readonly icon = 'Clock'
  readonly tone = 'ok' as const
  readonly description = 'The part of day (dawn, day, dusk, night), the weather on Map, and the minutes the World has run.'
  readonly order = 323
  readonly inputs = [dataIn('map', 'Map', 'mapRef', { optional: true, hint: 'Whose weather; left out, the map this board runs on' })]
  readonly outputs = [
    dataOut('dayPhase', 'Day Phase', 'string'),
    dataOut('weather', 'Weather', 'weather'),
    dataOut('minutes', 'Minutes', 'int')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const t = io.env.services.getWorldTime(strOf(io.input('map'), io.env.activeMapRef))
    return {
      dayPhase: { kind: 'string', value: t.dayPhase },
      weather: { kind: 'ref', refType: 'weather', id: t.weather },
      minutes: numberValue('int', [t.minutes])
    }
  }
}

registerLogicNode(new WorldTimeNode(), 'builtin')

import { LogicNodeDef, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'

class WorldTimeNode extends LogicNodeDef {
  readonly id = 'logic_get_world_time'
  readonly label = 'World Time & Weather'
  readonly groupId = 'info'
  readonly subgroupId = 'world'
  readonly icon = 'Clock'
  readonly tone = 'ok' as const
  readonly description = 'Outputs current day phase (dawn/day/dusk/night), weather, and total minutes.'
  readonly order = 323
  readonly outputs = [
    dataOut('dayPhase', 'Day Phase', 'string'),
    dataOut('weather', 'Weather', 'weather'),
    dataOut('minutes', 'Minutes', 'int')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const t = io.env.services.getWorldTime()
    return {
      dayPhase: { kind: 'string', value: t.dayPhase },
      weather: { kind: 'ref', refType: 'weather', id: t.weather },
      minutes: numberValue('int', [t.minutes])
    }
  }
}

registerLogicNode(new WorldTimeNode(), 'builtin')

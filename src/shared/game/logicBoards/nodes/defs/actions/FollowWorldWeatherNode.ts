import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { tell } from '../../parts'
import { strOf } from '../../read'

class FollowWorldWeatherNode extends LogicNodeDef {
  readonly id = 'logic_follow_world_weather'
  readonly label = 'Follow World Weather'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'CloudSun'
  readonly tone = 'ok' as const
  readonly description = 'Takes away the weather a map has of its own, so it has the World’s again.'
  readonly order = 603
  readonly inputs = [execIn(), dataIn('targetMap', 'Target Map', 'mapRef', { optional: true, hint: 'Left out, the map this board runs on' })]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    tell(io, io.env.services.followWorldWeather(strOf(io.input('targetMap'), io.env.activeMapRef)))
    io.fire('next')
  }
}

registerLogicNode(new FollowWorldWeatherNode(), 'builtin')

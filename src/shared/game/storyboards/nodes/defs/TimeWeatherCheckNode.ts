import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { ConditionNodeDef } from '../kinds/ConditionNodeDef'

export class TimeWeatherCheckNode extends ConditionNodeDef {
  readonly id = 'time_weather_check'
  readonly label = 'Time / Weather Check'
  readonly subgroup = 'World & Actor'
  readonly badge = 'TIME?'
  readonly description = 'Check current day phase (dawn/day/dusk/night) or active weather.'
  readonly icon = 'Clock'
  readonly order = 2506
  readonly defaultData = { dayPhase: 'night', weather: '' }
  readonly exposable: readonly ExposableFieldSpec[] = [{ key: 'weather', label: 'Weather', kind: 'weather' }]
}

registerBoardNode(new TimeWeatherCheckNode(), BUILTIN_BOARD_NODE_OWNER)

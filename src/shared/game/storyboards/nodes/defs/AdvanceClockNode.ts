import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class AdvanceClockNode extends StoryNodeDef {
  readonly id = 'advance_clock'
  readonly label = 'Advance Clock / Rest'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Travel & Time'
  readonly badge = 'CLOCK'
  readonly description = 'Fast-forward World Almanac time or trigger Short / Long Rest.'
  readonly tone = 'ok'
  readonly icon = 'Clock'
  readonly order = 4016
  readonly defaultData = { clockAdvanceMinutes: 60, restKind: 'none' }
  readonly exposable: readonly ExposableFieldSpec[] = [{ key: 'clockAdvanceMinutes', label: 'Minutes', kind: 'number' }]
}

registerBoardNode(new AdvanceClockNode(), BUILTIN_BOARD_NODE_OWNER)

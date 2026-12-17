import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { StoryNodeDef } from '../StoryNodeDef'

export class FireEventNode extends StoryNodeDef {
  readonly id = 'fire_event'
  readonly label = 'Activate World Event'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Triggers & Events'
  readonly badge = 'FIRE'
  readonly description = 'Activate a World Meta-Event or regional crisis in the background.'
  readonly tone = 'alert'
  readonly icon = 'Flame'
  readonly order = 4010
  readonly defaultData = { eventId: '' }
}

registerBoardNode(new FireEventNode(), BUILTIN_BOARD_NODE_OWNER)

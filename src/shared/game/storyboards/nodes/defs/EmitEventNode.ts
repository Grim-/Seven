import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { StoryNodeDef } from '../StoryNodeDef'

export class EmitEventNode extends StoryNodeDef {
  readonly id = 'emit_event'
  readonly label = 'Emit Trigger Signal'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Triggers & Events'
  readonly badge = 'EMIT'
  readonly description = 'Emit a named ECS trigger event so listeners and world reactions respond.'
  readonly tone = 'cyan'
  readonly icon = 'Radio'
  readonly order = 4011
  readonly defaultData = { emitEventName: '', emitEventPayload: '' }
}

registerBoardNode(new EmitEventNode(), BUILTIN_BOARD_NODE_OWNER)

import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { StoryNodeDef } from '../StoryNodeDef'

export class RunTriggerActionNode extends StoryNodeDef {
  readonly id = 'run_trigger_action'
  readonly label = 'Run Trigger Action'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Triggers & Events'
  readonly badge = 'TRIG'
  readonly description = 'Execute any reusable Stored Trigger Action from the vault.'
  readonly tone = 'accent'
  readonly icon = 'Zap'
  readonly order = 4009
  readonly defaultData = { triggerActionId: '', actorRef: '@player' }
}

registerBoardNode(new RunTriggerActionNode(), BUILTIN_BOARD_NODE_OWNER)

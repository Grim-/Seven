import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { StoryNodeDef } from '../StoryNodeDef'

export class DoVerbNode extends StoryNodeDef {
  readonly id = 'do_verb'
  readonly label = 'Do verb'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Triggers & Events'
  readonly badge = 'VERB'
  readonly description = 'Perform an action offered by a map object.'
  readonly tone = 'accent'
  readonly icon = 'WandSparkles'
  readonly order = 4007
}

registerBoardNode(new DoVerbNode(), BUILTIN_BOARD_NODE_OWNER)

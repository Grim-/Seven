import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { StoryNodeDef } from '../StoryNodeDef'

export class RunPiecesNode extends StoryNodeDef {
  readonly id = 'run_pieces'
  readonly label = 'Run pieces'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Triggers & Events'
  readonly badge = 'EFFECT'
  readonly description = 'Run effect pieces from the caller on a character or party.'
  readonly tone = 'accent'
  readonly icon = 'Zap'
  readonly order = 4008
  readonly defaultData = { pieces: [], actorRef: '@player' }
}

registerBoardNode(new RunPiecesNode(), BUILTIN_BOARD_NODE_OWNER)

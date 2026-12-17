import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { STORYBOARD_EXPORTS, type ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class OpenStageNode extends StoryNodeDef {
  readonly id = 'open_stage'
  readonly label = 'Open Storyboard Stage'
  readonly group = 'Story & Stage'
  readonly subgroup = 'Stage & Audio'
  readonly waitsForScreen = true
  readonly badge = 'STAGE'
  readonly description = 'Open the illustrated Storyboard Stage to play another Storyboard from any branch.'
  readonly tone = 'accent'
  readonly icon = 'Film'
  readonly order = 4021
  readonly defaultData = { storyboardId: '' }
  readonly exports: ExportFields = { storyboardId: STORYBOARD_EXPORTS }
}

registerBoardNode(new OpenStageNode(), BUILTIN_BOARD_NODE_OWNER)

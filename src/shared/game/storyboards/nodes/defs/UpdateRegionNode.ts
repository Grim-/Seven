import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { StoryNodeDef } from '../StoryNodeDef'

export class UpdateRegionNode extends StoryNodeDef {
  readonly id = 'update_region'
  readonly label = 'Update Region'
  readonly group = 'World & Triggers'
  readonly subgroup = 'World State'
  readonly badge = 'REGION'
  readonly description = 'Update a World Region’s summary or state.'
  readonly tone = 'ok'
  readonly icon = 'Globe'
  readonly order = 4002
  readonly defaultData = { regionKey: '', regionSummary: '' }
}

registerBoardNode(new UpdateRegionNode(), BUILTIN_BOARD_NODE_OWNER)

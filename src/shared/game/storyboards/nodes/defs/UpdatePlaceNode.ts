import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { StoryNodeDef } from '../StoryNodeDef'

export class UpdatePlaceNode extends StoryNodeDef {
  readonly id = 'update_place'
  readonly label = 'Update Place'
  readonly group = 'World & Triggers'
  readonly subgroup = 'World State'
  readonly badge = 'PLACE'
  readonly description = 'Update a World Place’s current state, description, or artwork.'
  readonly tone = 'ok'
  readonly icon = 'MapPin'
  readonly order = 4001
  readonly defaultData = { placeKey: '', placeNow: '', placeLooks: '' }
}

registerBoardNode(new UpdatePlaceNode(), BUILTIN_BOARD_NODE_OWNER)

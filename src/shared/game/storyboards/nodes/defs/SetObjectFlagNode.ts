import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class SetObjectFlagNode extends StoryNodeDef {
  readonly id = 'set_object_flag'
  readonly label = 'Set Map Object Flag'
  readonly group = 'World & Triggers'
  readonly subgroup = 'World State'
  readonly badge = 'OBJ'
  readonly description = 'Flip a switch, lock, or state flag on a specific Map Object.'
  readonly tone = 'ok'
  readonly icon = 'KeyRound'
  readonly order = 4003
  readonly defaultData = { mapId: '', objectId: '', flag: 'opened', varValue: 'true' }
  readonly exports: ExportFields = { mapId: 'map' }
}

registerBoardNode(new SetObjectFlagNode(), BUILTIN_BOARD_NODE_OWNER)

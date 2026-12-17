import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class MoveActorNode extends StoryNodeDef {
  readonly id = 'move_actor'
  readonly label = 'Move Character / NPC'
  readonly group = 'Character Actions'
  readonly subgroup = 'Party & Presence'
  readonly badge = 'MOVE'
  readonly description = 'Move an NPC or party member to a Place or Map.'
  readonly tone = 'ok'
  readonly icon = 'Footprints'
  readonly order = 5009
  readonly defaultData = { actorRef: '', placeKey: '' }
  readonly exports: ExportFields = { actorRef: SHEET_EXPORTS, mapId: 'map' }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'actorRef', label: 'Actor / Target', kind: 'actor_multi' },
    { key: 'placeKey', label: 'Destination Place', kind: 'place' }
  ]
}

registerBoardNode(new MoveActorNode(), BUILTIN_BOARD_NODE_OWNER)

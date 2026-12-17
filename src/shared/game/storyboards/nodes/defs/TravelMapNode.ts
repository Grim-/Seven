import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { StoryNodeDef } from '../StoryNodeDef'

export class TravelMapNode extends StoryNodeDef {
  readonly id = 'travel_map'
  readonly label = 'Travel / Portal'
  readonly group = 'World & Triggers'
  readonly subgroup = 'Travel & Time'
  readonly badge = 'PORTAL'
  readonly description = 'Transition the party to another Map, Place, or World.'
  readonly tone = 'ok'
  readonly icon = 'Compass'
  readonly order = 4015
  readonly defaultData = { targetWorldId: '', placeKey: '', mapId: '', travelMinutes: 0 }
  readonly exports: ExportFields = { mapId: 'map' }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'targetWorldId', label: 'Target World', kind: 'world' },
    { key: 'placeKey', label: 'Target Place', kind: 'place' },
    { key: 'mapId', label: 'Target Map', kind: 'map' },
    { key: 'travelMinutes', label: 'Travel Time (Minutes)', kind: 'number' }
  ]
}

registerBoardNode(new TravelMapNode(), BUILTIN_BOARD_NODE_OWNER)

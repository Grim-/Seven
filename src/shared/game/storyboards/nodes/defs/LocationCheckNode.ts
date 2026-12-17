import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import { SHEET_EXPORTS, type ExportFields } from '../../exports'
import type { ExposableFieldSpec } from '../../types'
import { ConditionNodeDef } from '../kinds/ConditionNodeDef'

export class LocationCheckNode extends ConditionNodeDef {
  readonly id = 'location_check'
  readonly label = 'Location Check'
  readonly subgroup = 'World & Actor'
  readonly badge = 'HERE?'
  readonly description = 'Check if the party is in a specific Place, Voronoi Region, or Map.'
  readonly icon = 'Compass'
  readonly order = 2505
  readonly defaultData = { placeKey: '', regionKey: '', mapId: '' }
  readonly exports: ExportFields = { mapId: 'map', actorRef: SHEET_EXPORTS }
  readonly exposable: readonly ExposableFieldSpec[] = [
    { key: 'placeKey', label: 'Place', kind: 'place' },
    { key: 'regionKey', label: 'Region', kind: 'region' },
    { key: 'mapId', label: 'Map', kind: 'map' }
  ]
}

registerBoardNode(new LocationCheckNode(), BUILTIN_BOARD_NODE_OWNER)

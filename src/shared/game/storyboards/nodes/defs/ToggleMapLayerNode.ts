import { BUILTIN_BOARD_NODE_OWNER, registerBoardNode } from '../../../../extensions/nodes/registry'
import type { ExportFields } from '../../exports'
import { StoryNodeDef } from '../StoryNodeDef'

export class ToggleMapLayerNode extends StoryNodeDef {
  readonly id = 'toggle_map_layer'
  readonly label = 'Toggle Map Layer'
  readonly group = 'World & Triggers'
  readonly subgroup = 'World State'
  readonly badge = 'LAYER'
  readonly description = 'Show, hide, or change collision on a Map layer (secret doors, bridges, fog).'
  readonly tone = 'ok'
  readonly icon = 'Layers'
  readonly order = 4004
  readonly defaultData = { mapId: '', layerId: '', layerVisible: true }
  readonly exports: ExportFields = { mapId: 'map' }
}

registerBoardNode(new ToggleMapLayerNode(), BUILTIN_BOARD_NODE_OWNER)

import type { GraphInputSpec, GraphNodeIO, GraphNodeResult, GraphOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { WANG_TERRAINS_INSPECTOR } from '../../controls'

export class MapOutputNode extends MapNodeDef {
  readonly id = 'map_output'
  readonly label = 'Map Output'
  readonly group = 'Outputs'
  readonly order = 999
  readonly isOutput = true
  readonly inspector = WANG_TERRAINS_INSPECTOR
  readonly description =
    "The graph's result: the Map's tiles become the tile layers (each Tile drawn with its Wang terrain, picked below or auto-matched by name), and Landmarks become spawn markers."
  readonly inputs: readonly GraphInputSpec[] = [
    { id: 'map', label: 'Map', hint: 'The finished map.', type: { type: 'map', rank: 'value' } },
    { id: 'anchors', label: 'Landmarks', hint: 'Spots saved with the map as spawn markers.', type: { type: 'shapes', rank: 'value' }, optional: true }
  ]
  readonly outputs: readonly GraphOutputSpec[] = [
    { id: 'map', label: 'Final Map', type: { type: 'map', rank: 'value' } },
    { id: 'anchors', label: 'Landmarks', type: { type: 'shapes', rank: 'value' } }
  ]
  readonly params: readonly ExtensionParamField[] = [{ kind: 'text', id: 'layerName', label: 'Layer Prefix', placeholder: 'Generated', default: 'Generated', group: 'Output' }]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const map = io.input('map')
    const anchors = io.input('anchors')
    return { ...(map ? { map } : {}), ...(anchors ? { anchors } : {}) }
  }
}

registerMapNode(new MapOutputNode())

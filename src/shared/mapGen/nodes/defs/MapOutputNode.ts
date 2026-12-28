import type { MapInputSpec, GraphNodeIO, GraphNodeResult, MapOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { WANG_TERRAINS_INSPECTOR } from '../../controls'
import { MapPort, landmarksPort } from '../ports'

export class MapOutputNode extends MapNodeDef {
  readonly id = 'map_output'
  readonly label = 'Map Output'
  readonly group = 'Outputs'
  readonly order = 999
  readonly isOutput = true
  readonly inspector = WANG_TERRAINS_INSPECTOR
  readonly description =
    "The graph's result: the Map's tiles become the tile layers (each Tile drawn with the Wang terrain its tileset links it to, or the one picked below), and Landmarks become named spots on that map."
  readonly inputs: readonly MapInputSpec[] = [
    new MapPort('map', 'Map', { hint: 'The finished map.' }),
    landmarksPort({ optional: true, wireOnly: true })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new MapPort('map', 'Final Map'),
    landmarksPort()
  ]
  readonly params: readonly ExtensionParamField[] = [
    { kind: 'text', id: 'layerName', label: 'Layer Prefix', placeholder: 'Generated', default: 'Generated', group: 'Output' },
    {
      kind: 'boolean',
      id: 'goBetween',
      label: 'Go-between terrain',
      default: false,
      group: 'Output',
      hint: 'Where two terrains meet that the tileset has no blend for, draw a terrain it blends with both between them. Walking still follows each tile’s own Tile.'
    }
  ]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const map = io.input('map')
    const anchors = io.input('anchors')
    return { ...(map ? { map } : {}), ...(anchors ? { anchors } : {}) }
  }
}

registerMapNode(new MapOutputNode())

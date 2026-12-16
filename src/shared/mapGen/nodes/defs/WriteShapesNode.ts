import { cloneMap, rederiveTiles, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import type { ExtensionParamField } from '@shared/extensions/paramSchema'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { MAP_TO_CHANGE, MAP_TYPE } from '../io'

export class WriteShapesNode extends MapNodeDef {
  readonly id = 'write_shapes'
  readonly label = 'Write Shapes'
  readonly group = 'Combiners'
  readonly order = 240
  readonly description =
    'Writes a collection of Shapes onto a map: the shapes themselves (as a named collection) and each shape’s own Biome on its cells. Shapes without a Biome leave their cells as they are.'
  readonly inputs: readonly GraphInputSpec[] = [MAP_TO_CHANGE, { id: 'shapes', label: 'Shapes', hint: 'Shapes to write', type: { type: 'shapes', rank: 'value' } }]
  readonly params: readonly ExtensionParamField[] = [{ kind: 'text', id: 'collection', label: 'Collection', placeholder: 'rooms, islands…', default: 'rooms', group: 'Shapes' }]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'out', label: 'Map', type: MAP_TYPE }]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    const v = io.input('shapes')
    if (src?.kind !== 'map' || v?.kind !== 'shapes') return {}
    const { shapes } = v
    if (shapes.width !== src.map.width || shapes.height !== src.map.height) {
      io.issue('Shapes and Map are different sizes')
      return {}
    }
    const out = cloneMap(src.map)
    const name = String(io.param('collection') ?? '').trim() || 'shapes'
    out.collections[name] = shapes
    for (let i = 0; i < out.tiles.length; i++) {
      const biome = shapes.items[shapes.index[i] - 1]?.biome
      if (!biome) continue
      out.biome.id[i] = biome.id
      out.biome.main[i] = biome.main
    }
    return { out: { kind: 'map', map: rederiveTiles(out) } }
  }
}

registerMapNode(new WriteShapesNode())

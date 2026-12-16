import { biomeTileAt, compAt, gridOf, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'

export class SampleBiomeNode extends MapNodeDef {
  readonly id = 'sample_biome'
  readonly label = 'Sample Biome'
  readonly group = 'Select'
  readonly order = 330
  readonly description =
    "The Tile a Biome gives at each cell of a Map, by the Biome's rules reading the Map's channels and coast. The Map is not changed: stamp or bind the result yourself."
  readonly inputs: readonly GraphInputSpec[] = [
    { id: 'map', label: 'Map', hint: 'The channels and coast the rules read.', type: { type: 'map', rank: 'value' } },
    { id: 'biome', label: 'Biome', hint: 'One Biome, or one per cell.', type: { type: 'biome', rank: 'any' } }
  ]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'tiles', label: 'Tiles', hint: 'The Tile at each cell.', type: { type: 'tile', rank: 'field' } }]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const m = io.input('map')
    const b = io.input('biome')
    if (m?.kind !== 'map' || b?.kind !== 'biome') return {}
    const { map } = m
    const reader = { map }
    const codes = new Float32Array(map.width * map.height)
    for (let i = 0; i < codes.length; i++) codes[i] = biomeTileAt(Math.round(compAt(b.id, i, map.width)), Math.round(compAt(b.main, i, map.width)), reader, i)
    return { tiles: { kind: 'tile', code: gridOf(map.width, map.height, codes) } }
  }
}

registerMapNode(new SampleBiomeNode())

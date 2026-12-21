import { biomeTileAt, compAt, gridOf, type MapInputSpec, type GraphNodeIO, type GraphNodeResult, type MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { BiomePort, MapPort, TilePort } from '../ports'

export class SampleBiomeNode extends MapNodeDef {
  readonly id = 'sample_biome'
  readonly label = 'Sample Biome'
  readonly group = 'Paint & Layer'
  readonly order = 330
  readonly description =
    "The Tile a Biome gives at each cell of a Map, by the Biome's rules reading the Map's channels and coast. The Map is not changed: stamp or bind the result yourself."
  readonly inputs: readonly MapInputSpec[] = [
    new MapPort('map', 'Map', { hint: 'The channels and coast the rules read.' }),
    new BiomePort('biome', 'Biome', { hint: 'One Biome, or one per cell.' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new TilePort('tiles', 'Tiles', { hint: 'The Tile at each cell.' })]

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

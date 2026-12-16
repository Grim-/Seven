import { bindBiome, compAt, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { MAP_TO_CHANGE, MAP_TYPE, identityIn, identityOf } from '../io'

export class ApplyMaskNode extends MapNodeDef {
  readonly id = 'apply_mask'
  readonly label = 'Apply to Mask'
  readonly group = 'Combiners'
  readonly order = 230
  readonly description =
    'Writes a Fill onto a map where a raw Float mask (a caldera, a noise or gradient mask) is 0.5 or more. Shapes made by generators, stamps and paths already carry their own Fill; this is only for bare masks.'
  readonly inputs: readonly GraphInputSpec[] = [
    MAP_TO_CHANGE,
    { id: 'mask', label: 'Mask', hint: 'Where to write: 0.5 or more is in.', type: { type: 'float', rank: 'field' } },
    identityIn('fill', 'Fill', 'Biome or Tile to write', 'fresh_water')
  ]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'out', label: 'Map', type: MAP_TYPE }]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    const mask = io.input('mask')
    const fill = identityOf(io, 'fill')
    if (src?.kind !== 'map' || mask?.kind !== 'number' || !fill) return {}
    const { width } = src.map
    return { out: { kind: 'map', map: bindBiome(src.map, fill, (i) => compAt(mask.lanes[0], i, width) >= 0.5) } }
  }
}

registerMapNode(new ApplyMaskNode())

import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { VOLCANO_GRAPH, node, output, root, wires } from '../recipeParts'

export class CraterLakeRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:crater-lake'
  readonly name = 'Crater Lake Volcano'
  readonly category = 'Proof'
  readonly order = 111
  readonly description =
    'Runs Volcano as a Subgraph, overrides its exposed Fill with Fresh Water and widens its Crater, then grows the exposed Caldera mask minus itself to ring the lake with cracked earth.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      node('n_radius', 'value_float', 340, 260, { value: 0.18 }),
      node('n_water', 'value_tile', 340, 460, { value: 'fresh_water' }),
      node('n_volcano', 'subgraph', 640, 180, {}, { graph: VOLCANO_GRAPH }),
      node('n_grow', 'shape_grow', 940, 420, { radius: [3, 3] }),
      node('n_rimRing', 'math_subtract', 1240, 420),
      node('n_scorch', 'apply_mask', 1540, 180, { fill: 'cracked_earth' }),
      output(1840, 180, 'Crater Lake')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_radius.value → n_volcano.n_crater/radius',
      'n_water.value → n_volcano.n_lava/fill',
      'n_volcano.n_rim/out → n_grow.in',
      'n_grow.out → n_rimRing.a',
      'n_volcano.n_rim/out → n_rimRing.b',
      'n_volcano.n_out/map → n_scorch.in',
      'n_rimRing.out → n_scorch.mask',
      'n_scorch.out → n_out.map'
    )
  }
}

registerMapRecipe(new CraterLakeRecipe())

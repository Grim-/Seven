import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { VOLCANO_GRAPH, island, node, output, root, wires } from '../recipeParts'

export class IslandVolcanoRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:island-volcano'
  readonly name = 'Island + Volcano Subgraph'
  readonly category = 'Proof'
  readonly order = 110
  readonly size = 96
  readonly description =
    'A large Temperate island runs the Volcano graph as a Subgraph, sets its exposed Crater Radius wider, and places its Map at half size in the middle, by that Map’s own land.'

  nodes(): MapGraphNode[] {
    return [
      root(96),
      island(),
      node('n_radius', 'value_float', 340, 520, { value: 0.16 }),
      node('n_volcano', 'subgraph', 640, 420, {}, { graph: VOLCANO_GRAPH }),
      node('n_place', 'place_map', 940, 180, { scale: 0.5 }),
      output(1240, 180, 'Island + Volcano')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_land.in',
      'n_radius.value → n_volcano.n_crater/radius',
      'n_land.terrain → n_place.base',
      'n_volcano.n_out/map → n_place.piece',
      'n_volcano.n_out/map.land → n_place.mask',
      'n_place.out → n_out.map'
    )
  }
}

registerMapRecipe(new IslandVolcanoRecipe())

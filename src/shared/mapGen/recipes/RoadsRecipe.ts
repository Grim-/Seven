import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { node, output, root, shaperNode, wires } from '../recipeParts'

export class RoadsRecipe extends MapRecipeDef {
  readonly id = 'builtin:overworld:roads'
  readonly name = 'Roads Between Landmarks'
  readonly category = 'Overworld'
  readonly order = 60
  readonly description = 'Carve Path joins the landmarks over the cheapest ground (no uphill bias) in Gravel. Rivers are carved the same way in Fresh Water.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      node('n_shaper', shaperNode('stamped'), 340, 180, { biome: 'temperate' }),
      node('n_elev', 'elevation_pass', 630, 180),
      node('n_rivers', 'carve_path', 920, 180, { fill: 'fresh_water' }),
      node('n_anchors', 'semantic_anchors', 920, 520, { maxAnchors: 6 }),
      node('n_road', 'carve_path', 1210, 300, {
        fill: 'gravel',
        uphill: 0,
        costWeight: 6,
        wander: 0.1,
        merge: 0.8,
        channel: [0.5, 0.5],
        variation: 0,
        bank: 1
      }),
      node('n_climate', 'climate', 1500, 300),
      output(1790, 240, 'Roads')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_shaper.in',
      'n_shaper.terrain → n_elev.terrain',
      'n_elev.terrain → n_rivers.in',
      'n_elev.terrain → n_anchors.in',
      'n_rivers.map → n_road.in',
      'n_anchors.anchors → n_road.points',
      'n_road.map → n_climate.in',
      'n_climate.out → n_out.map',
      'n_anchors.anchors → n_out.anchors'
    )
  }
}

registerMapRecipe(new RoadsRecipe())

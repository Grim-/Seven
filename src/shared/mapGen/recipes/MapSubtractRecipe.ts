import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { island, node, output, root, wires } from '../recipeParts'

export class MapSubtractRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:map-subtract'
  readonly name = 'Map − Number'
  readonly category = 'Proof'
  readonly order = 107
  readonly description =
    'A whole Map wired into Subtract: every continuous channel (height, temperature, moisture, water, land) drops by 0.35; Tiles, Biomes and coast bands are never subtracted, and every Tile is worked out again from the new channels.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      island(),
      node('n_elev', 'elevation_pass', 640, 180),
      node('n_climate', 'climate', 940, 180),
      node('n_amount', 'value_float', 940, 520, { value: 0.35 }),
      node('n_sub', 'math_subtract', 1240, 260),
      output(1540, 260, 'Map − Number')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_land.in',
      'n_land.terrain → n_elev.terrain',
      'n_elev.terrain → n_climate.in',
      'n_climate.out → n_sub.a',
      'n_amount.value → n_sub.b',
      'n_sub.out → n_out.map'
    )
  }
}

registerMapRecipe(new MapSubtractRecipe())

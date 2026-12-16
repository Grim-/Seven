import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { island, node, output, root, wires } from '../recipeParts'

export class WaterToLavaRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:water-to-lava'
  readonly name = 'Water to Lava'
  readonly category = 'Proof'
  readonly order = 105
  readonly description = 'Select Tile finds the sea and the rivers in the map’s own tiles; Max joins them and Apply Mask turns all of it to Lava.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      island(),
      node('n_elev', 'elevation_pass', 640, 180),
      node('n_seaTile', 'value_tile', 640, 520, { value: 'sea_water' }),
      node('n_riverTile', 'value_tile', 640, 680, { value: 'fresh_water' }),
      node('n_sea', 'select_tile', 940, 420),
      node('n_river', 'select_tile', 940, 640),
      node('n_water', 'math_max', 1240, 520),
      node('n_lava', 'apply_mask', 1540, 180, { fill: 'lava' }),
      output(1840, 180, 'Water to Lava')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_land.in',
      'n_land.terrain → n_elev.terrain',
      'n_elev.terrain.tiles → n_sea.tiles',
      'n_seaTile.value → n_sea.tile',
      'n_elev.terrain.tiles → n_river.tiles',
      'n_riverTile.value → n_river.tile',
      'n_sea.mask → n_water.a',
      'n_river.mask → n_water.b',
      'n_elev.terrain → n_lava.in',
      'n_water.out → n_lava.mask',
      'n_lava.out → n_out.map'
    )
  }
}

registerMapRecipe(new WaterToLavaRecipe())

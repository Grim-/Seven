import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { island, node, output, root, wires } from '../recipeParts'

export class RingOfFireRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:ring-of-fire'
  readonly name = 'Coastline Ring of Fire'
  readonly category = 'Proof'
  readonly order = 112
  readonly description =
    'Select Tile finds the sea, Shape Grow pushes it two cells inland, and Subtract removes the sea itself—leaving only the coastline strip, which Apply Mask turns to Lava.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      island(),
      node('n_elev', 'elevation_pass', 640, 180),
      node('n_seaTile', 'value_tile', 640, 520, { value: 'sea_water' }),
      node('n_sea', 'select_tile', 940, 420),
      node('n_grow', 'shape_grow', 1240, 420, { radius: [2, 2] }),
      node('n_coast', 'math_subtract', 1540, 420),
      node('n_lava', 'apply_mask', 1840, 180, { fill: 'lava' }),
      output(2140, 180, 'Ring of Fire')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_land.in',
      'n_land.terrain → n_elev.terrain',
      'n_elev.terrain.tiles → n_sea.tiles',
      'n_seaTile.value → n_sea.tile',
      'n_sea.mask → n_grow.in',
      'n_grow.out → n_coast.a',
      'n_sea.mask → n_coast.b',
      'n_elev.terrain → n_lava.in',
      'n_coast.out → n_lava.mask',
      'n_lava.out → n_out.map'
    )
  }
}

registerMapRecipe(new RingOfFireRecipe())

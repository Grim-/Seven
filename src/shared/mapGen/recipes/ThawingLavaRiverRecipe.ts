import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { island, node, output, root, wires } from '../recipeParts'

export class ThawingLavaRiverRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:thawing-lava-river'
  readonly name = 'Lava River Thawing Winter'
  readonly category = 'Proof'
  readonly order = 113
  readonly description =
    'Temperature is dropped to freeze the island, then Carve Path cuts a Lava river through it. The river’s Path is grown and added back to Temperature, thawing a corridor of grass through the snow.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      island(),
      node('n_elev', 'elevation_pass', 640, 180),
      node('n_climate', 'climate', 940, 180),
      node('n_cold', 'value_float', 940, 460, { value: 0.85 }),
      node('n_freeze', 'math_subtract', 1240, 360),
      node('n_from', 'gradient_radial', 1240, 620, { center: [0.5, 0.2], radius: 0.06 }),
      node('n_zero', 'value_float', 1240, 840, { value: 0 }),
      node('n_carve', 'carve_path', 1840, 180, { fill: 'lava', count: [1, 1], uphill: 0, costWeight: 8, wander: 0.1 }),
      node('n_glow', 'shape_grow', 1840, 520, { radius: [4, 4] }),
      node('n_thaw', 'math_add', 2140, 420),
      output(2440, 180, 'Thawing Lava River')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_land.in',
      'n_land.terrain → n_elev.terrain',
      'n_elev.terrain → n_climate.in',
      'n_climate.out.temperature → n_freeze.a',
      'n_cold.value → n_freeze.b',
      'n_land.terrain → n_from.in',
      'n_climate.out → n_carve.in',
      'n_freeze.out → n_carve.in.temperature',
      'n_from.out → n_carve.sources',
      'n_zero.value → n_carve.cost',
      'n_zero.value → n_carve.sinks',
      'n_carve.path → n_glow.in',
      'n_freeze.out → n_thaw.a',
      'n_glow.out → n_thaw.b',
      'n_carve.map → n_out.map',
      'n_thaw.out → n_out.map.temperature'
    )
  }
}

registerMapRecipe(new ThawingLavaRiverRecipe())

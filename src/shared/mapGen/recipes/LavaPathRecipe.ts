import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { island, node, output, root, wires } from '../recipeParts'

export class LavaPathRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:lava-path'
  readonly name = 'Guaranteed Lava Path'
  readonly category = 'Proof'
  readonly order = 106
  readonly description =
    'Carve Path runs Lava from near the top middle down to the bottom edge, whatever the land: Ends is 0 so only the map edge ends it (not the sea), and its Difficulty is built from two stepped gradients: a wall along the top and down both sides, so the only way out is down the middle. Its Depth lowers the height along the flow, and its Path, grown and minus itself, scorches the banks.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      island(),
      node('n_elev', 'elevation_pass', 640, 180),
      node('n_from', 'gradient_radial', 640, 520, { center: [0.5, 0.16], radius: 0.05 }),
      node('n_down', 'gradient_linear', 340, 760, { angle: 90 }),
      node('n_top', 'math_step', 640, 760, { edge: 0.1 }),
      node('n_topBand', 'math_invert', 940, 760),
      node('n_across', 'gradient_linear', 340, 1000, { angle: 0 }),
      node('n_middle', 'value_float', 340, 1240, { value: 0.5 }),
      node('n_offMiddle', 'math_difference', 640, 1000),
      node('n_sideBand', 'math_step', 940, 1000, { edge: 0.3 }),
      node('n_walls', 'math_max', 1240, 880),
      node('n_wallCost', 'value_float', 1240, 1120, { value: 50 }),
      node('n_cost', 'math_multiply', 1540, 880),
      node('n_noEnds', 'value_float', 940, 1240, { value: 0 }),
      node('n_carve', 'carve_path', 1240, 180, { fill: 'lava', count: [1, 1], uphill: 0, costWeight: 8, wander: 0.05 }),
      node('n_deep', 'value_float', 940, 640, { value: 6 }),
      node('n_dig', 'math_multiply', 1240, 520),
      node('n_lower', 'math_subtract', 1540, 400),
      node('n_banks', 'shape_grow', 1540, 700, { radius: [2, 2] }),
      node('n_bankOnly', 'math_subtract', 1840, 700),
      node('n_scorch', 'apply_mask', 2140, 180, { fill: 'cracked_earth' }),
      output(2440, 180, 'Lava Path')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_land.in',
      'n_land.terrain → n_elev.terrain',
      'n_land.terrain → n_from.in',
      'n_land.terrain → n_down.in',
      'n_land.terrain → n_across.in',
      'n_down.out → n_top.in',
      'n_top.out → n_topBand.in',
      'n_across.out → n_offMiddle.a',
      'n_middle.value → n_offMiddle.b',
      'n_offMiddle.out → n_sideBand.in',
      'n_topBand.out → n_walls.a',
      'n_sideBand.out → n_walls.b',
      'n_walls.out → n_cost.a',
      'n_wallCost.value → n_cost.b',
      'n_elev.terrain → n_carve.in',
      'n_from.out → n_carve.sources',
      'n_cost.out → n_carve.cost',
      'n_noEnds.value → n_carve.sinks',
      'n_carve.depth → n_dig.a',
      'n_deep.value → n_dig.b',
      'n_carve.map.height → n_lower.a',
      'n_dig.out → n_lower.b',
      'n_carve.path → n_banks.in',
      'n_banks.out → n_bankOnly.a',
      'n_carve.path → n_bankOnly.b',
      'n_carve.map → n_scorch.in',
      'n_lower.out → n_scorch.in.height',
      'n_bankOnly.out → n_scorch.mask',
      'n_scorch.out → n_out.map'
    )
  }
}

registerMapRecipe(new LavaPathRecipe())

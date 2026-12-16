import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { node, output, root, shaperNode, wires } from '../recipeParts'

export class FrozenHeartRecipe extends MapRecipeDef {
  readonly id = 'builtin:overworld:frozen-heart'
  readonly name = 'Frozen Heart Island'
  readonly category = 'Overworld'
  readonly order = 30
  readonly size = 96
  readonly description =
    'The further inland, the colder: Distance Inward measures how deep into the island each cell is, and Lerp uses it to pick Temperate at the coast and Tundra in the frozen heart. Previews show each step.'

  nodes(): MapGraphNode[] {
    return [
      root(96),
      node('n_shaper', shaperNode('stamped'), 400, 160, { biome: 'temperate' }),
      node('n_coast', 'coast_pass', 820, 80),
      node('n_inland', 'distance_inward', 820, 420, { maxDist: [18, 18] }),
      node('n_seeInland', 'preview', 1240, 420),
      node('n_warm', 'value_biome', 1240, 700, { value: 'temperate' }),
      node('n_cold', 'value_biome', 1240, 820, { value: 'tundra' }),
      node('n_mix', 'math_lerp', 1660, 560),
      node('n_paint', 'apply_mask', 2080, 160),
      node('n_elev', 'elevation_pass', 2500, 160),
      node('n_see', 'preview', 2920, 160),
      output(3340, 160, 'Frozen Heart')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_shaper.in',
      'n_shaper.terrain → n_coast.terrain',
      'n_shaper.terrain.land → n_inland.in',
      'n_inland.out → n_seeInland.in',
      'n_warm.value → n_mix.a',
      'n_cold.value → n_mix.b',
      'n_seeInland.out → n_mix.t',
      'n_coast.terrain → n_paint.in',
      'n_shaper.terrain.land → n_paint.mask',
      'n_mix.out → n_paint.fill',
      'n_paint.out → n_elev.terrain',
      'n_elev.terrain → n_see.in',
      'n_see.out → n_out.map'
    )
  }
}

registerMapRecipe(new FrozenHeartRecipe())

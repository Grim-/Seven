import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { island, node, output, root, wires } from '../recipeParts'

export class WinterRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:winter'
  readonly name = 'Winter: Snow and Walkable Ice'
  readonly category = 'Proof'
  readonly order = 104
  readonly description =
    'Temperature is lowered below freezing. Nothing else changes, yet the Biome turns ground to snow and rivers, shallows and sea to walkable ice. Run Map Graph on a board can apply this to any map.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      island(),
      node('n_elev', 'elevation_pass', 640, 180),
      node('n_climate', 'climate', 940, 180),
      node('n_cold', 'value_float', 940, 520, { value: 0.9 }),
      node('n_sub', 'math_subtract', 1240, 400),
      output(1540, 180, 'Winter')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_land.in',
      'n_land.terrain → n_elev.terrain',
      'n_elev.terrain → n_climate.in',
      'n_climate.out.temperature → n_sub.a',
      'n_cold.value → n_sub.b',
      'n_climate.out → n_out.map',
      'n_sub.out → n_out.map.temperature'
    )
  }
}

registerMapRecipe(new WinterRecipe())

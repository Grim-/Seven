import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { island, node, output, root, wires } from '../recipeParts'

export class BiomeIntoTileRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:biome-into-tile'
  readonly name = 'Biome Into a Tile Port'
  readonly category = 'Proof'
  readonly order = 102
  readonly description =
    'A Biome wired into a Tile port gives its main Tile (Tundra → Snow). Sample Biome gives the Tile a Biome would put on each cell of a map. Where Tundra would lay plain snow, Apply Mask puts Lava.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      island(),
      node('n_elev', 'elevation_pass', 640, 180),
      node('n_tundra', 'value_biome', 640, 520, { value: 'tundra' }),
      node('n_sample', 'sample_biome', 940, 360),
      node('n_snow', 'select_tile', 1240, 360),
      node('n_lava', 'apply_mask', 1540, 180, { fill: 'lava' }),
      output(1840, 180, 'Biome Into Tile')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_land.in',
      'n_land.terrain → n_elev.terrain',
      'n_elev.terrain → n_sample.map',
      'n_tundra.value → n_sample.biome',
      'n_sample.tiles → n_snow.tiles',
      'n_tundra.value → n_snow.tile',
      'n_elev.terrain → n_lava.in',
      'n_snow.mask → n_lava.mask',
      'n_lava.out → n_out.map'
    )
  }
}

registerMapRecipe(new BiomeIntoTileRecipe())

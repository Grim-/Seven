import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { island, node, output, root, wires } from '../recipeParts'

export class BiomesOnShapesRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:biomes-on-shapes'
  readonly name = 'Biomes Bound to Shapes'
  readonly category = 'Proof'
  readonly order = 101
  readonly size = 80
  readonly description =
    'Two stamps each carry their own Biome onto one Temperate island: a Desert blob and a Tundra cross. Each keeps its Biome’s own rules (dunes, frozen rivers) inside its shape.'

  nodes(): MapGraphNode[] {
    return [
      root(80),
      island(),
      node('n_blob', 'stamp_blob', 340, 520, { size: [30, 30] }),
      node('n_desert', 'stamp_apply', 640, 180, { fill: 'desert', offset: [-16, -12] }),
      node('n_cross', 'stamp_cross', 640, 520, { size: [26, 26] }),
      node('n_tundra', 'stamp_apply', 940, 180, { fill: 'tundra', offset: [16, 14] }),
      output(1240, 180, 'Biomes on Shapes')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_land.in',
      'n_land.terrain → n_desert.base',
      'n_blob.mask → n_desert.mask',
      'n_desert.map → n_tundra.base',
      'n_cross.mask → n_tundra.mask',
      'n_tundra.map → n_out.map'
    )
  }
}

registerMapRecipe(new BiomesOnShapesRecipe())

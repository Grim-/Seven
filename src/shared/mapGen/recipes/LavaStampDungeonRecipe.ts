import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { node, output, root, wires } from '../recipeParts'

export class LavaStampDungeonRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:stamp-dungeon'
  readonly name = 'Lava Stamp on a Dungeon'
  readonly category = 'Proof'
  readonly order = 100
  readonly description =
    'Place Stamp puts a silhouette onto a dungeon as Lava, and gives the placed silhouette as its own output, reused here to heat the cells under it. Wire an Image’s Color → A into Stamp to stamp a picture instead.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      node('n_dungeon', 'dungeon_standard', 340, 180, { biome: 'stone_dungeon' }),
      node('n_shape', 'stamp_circular', 340, 520, { size: [22, 22] }),
      node('n_place', 'stamp_apply', 640, 260, { fill: 'lava' }),
      output(940, 260, 'Lava Stamp')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_dungeon.in',
      'n_dungeon.dungeon → n_place.base',
      'n_shape.mask → n_place.mask',
      'n_place.map → n_out.map',
      'n_place.out → n_out.map.temperature'
    )
  }
}

registerMapRecipe(new LavaStampDungeonRecipe())

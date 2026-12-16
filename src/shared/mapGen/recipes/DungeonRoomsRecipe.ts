import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { node, output, root, wires } from '../recipeParts'

export class DungeonRoomsRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:dungeon-rooms'
  readonly name = 'Dungeon Rooms by Biome'
  readonly category = 'Proof'
  readonly order = 108
  readonly description =
    'Each room of a dungeon is given Ice Cave or Lava Cave at random. A top-to-bottom gradient times noise, plus a base warmth, is written as temperature, so the south runs hot: lava pools in Lava Cave rooms there, snow in the warmer Ice Cave rooms.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      node('n_dungeon', 'dungeon_standard', 340, 180, { biome: 'stone_dungeon' }),
      node('n_rooms', 'randomize_biome', 640, 420, { chance: 1, a: 'ice_cave', b: 'lava_cave' }),
      node('n_write', 'write_shapes', 940, 180, {}, { collection: 'rooms' }),
      node('n_grad', 'gradient_linear', 640, 700, { angle: 90 }),
      node('n_noise', 'noise_mask', 640, 940),
      node('n_heat', 'math_multiply', 940, 760),
      node('n_warmth', 'value_float', 940, 1000, { value: 0.45 }),
      node('n_warm', 'math_add', 1240, 760),
      output(1240, 180, 'Dungeon Rooms')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_dungeon.in',
      'n_dungeon.dungeon.shapes:rooms → n_rooms.shapes',
      'n_dungeon.dungeon → n_write.in',
      'n_rooms.out → n_write.shapes',
      'n_dungeon.dungeon → n_grad.in',
      'n_dungeon.dungeon → n_noise.in',
      'n_grad.out → n_heat.a',
      'n_noise.noise → n_heat.b',
      'n_heat.out → n_warm.a',
      'n_warmth.value → n_warm.b',
      'n_write.out → n_out.map',
      'n_warm.out → n_out.map.temperature'
    )
  }
}

registerMapRecipe(new DungeonRoomsRecipe())

import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { node, output, root, wires } from '../recipeParts'

export class MoltenCoreDungeonRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:molten-core-dungeon'
  readonly name = 'Frozen Dungeon, Molten Core'
  readonly category = 'Proof'
  readonly order = 114
  readonly description =
    'Rooms are split between Ice Cave and Lava Cave while a centered radial gradient sets Temperature: outer rooms freeze, the core runs hot, and a circular Lava stamp cracks the stone around it.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      node('n_dungeon', 'dungeon_standard', 340, 180, { biome: 'stone_dungeon' }),
      node('n_rooms', 'randomize_biome', 640, 420, { chance: 1, a: 'ice_cave', b: 'lava_cave' }),
      node('n_write', 'write_shapes', 940, 180, {}, { collection: 'rooms' }),
      node('n_radial', 'gradient_radial', 640, 700, { center: [0.5, 0.5], radius: 0.45 }),
      node('n_chill', 'value_float', 640, 940, { value: 0.45 }),
      node('n_heatField', 'math_subtract', 940, 760),
      node('n_circle', 'stamp_circular', 1240, 520, { size: [14, 14] }),
      node('n_pit', 'stamp_apply', 1540, 180, { fill: 'lava' }),
      node('n_grow', 'shape_grow', 1540, 520, { radius: [2, 2] }),
      node('n_ring', 'math_subtract', 1840, 520),
      node('n_crack', 'apply_mask', 2140, 180, { fill: 'cracked_earth' }),
      output(2440, 180, 'Molten Core')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_dungeon.in',
      'n_dungeon.dungeon.shapes:rooms → n_rooms.shapes',
      'n_dungeon.dungeon → n_write.in',
      'n_rooms.out → n_write.shapes',
      'n_dungeon.dungeon → n_radial.in',
      'n_radial.out → n_heatField.a',
      'n_chill.value → n_heatField.b',
      'n_write.out → n_pit.base',
      'n_heatField.out → n_pit.base.temperature',
      'n_circle.mask → n_pit.mask',
      'n_pit.out → n_grow.in',
      'n_grow.out → n_ring.a',
      'n_pit.out → n_ring.b',
      'n_pit.map → n_crack.in',
      'n_ring.out → n_crack.mask',
      'n_crack.out → n_out.map'
    )
  }
}

registerMapRecipe(new MoltenCoreDungeonRecipe())

import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import type { MapGeneratorArchetype } from '@shared/extensions/mapGen/registry'
import type { MapGraphNode } from '../../../mapGraphs'
import { node, output, root, wires } from '../../recipeParts'

/** The recipe of one dungeon archetype: rooms given Biomes, corridors carved, landmarks found. */
export class DungeonRecipe extends MapRecipeDef {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly order: number
  readonly category = 'Dungeon'
  private readonly kind: string

  constructor(archetype: MapGeneratorArchetype, index: number) {
    super()
    this.kind = archetype.id.replace(/^dungeon:/, '')
    this.id = `builtin:dungeon:${this.kind}`
    this.name = archetype.label
    this.description = archetype.description
    this.order = 70 + index
  }

  nodes(): MapGraphNode[] {
    return [
      root(64),
      node('n_gen', `dungeon_${this.kind}`, 340, 180, { biome: 'stone_dungeon' }),
      node('n_rooms', 'randomize_biome', 630, 420, { chance: 0.35, a: 'tundra', b: 'desert' }),
      node('n_write', 'write_shapes', 920, 180, {}, { collection: 'rooms' }),
      node('n_corr', 'corridor_pass', 1210, 180),
      node('n_ca', 'automata_smooth_corners', 1500, 360),
      node('n_anchors', 'semantic_anchors', 2080, 420, { maxAnchors: 10 }),
      output(2370, 260, this.name)
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_gen.in',
      'n_gen.dungeon.shapes:rooms → n_rooms.shapes',
      'n_gen.dungeon → n_write.in',
      'n_rooms.out → n_write.shapes',
      'n_write.out → n_corr.dungeon',
      'n_corr.dungeon.floor → n_ca.in',
      'n_corr.dungeon → n_out.map',
      'n_ca.out → n_out.map.floor',
      'n_corr.dungeon → n_anchors.in',
      'n_ca.out → n_anchors.in.floor',
      'n_anchors.anchors → n_out.anchors'
    )
  }
}

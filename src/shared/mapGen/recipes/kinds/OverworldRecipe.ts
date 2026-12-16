import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef } from '@shared/extensions/mapGen/recipes'
import type { MapGeneratorArchetype } from '@shared/extensions/mapGen/registry'
import type { MapGraphNode } from '../../../mapGraphs'
import { node, output, root, shaperNode, wires } from '../../recipeParts'

/** The recipe of one overworld land shaper: its land, then coast, hills, rivers and climate. */
export class OverworldRecipe extends MapRecipeDef {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly order: number
  readonly category = 'Overworld'

  constructor(
    private readonly archetype: MapGeneratorArchetype,
    index: number
  ) {
    super()
    this.id = `builtin:overworld:${archetype.id.replace(/^overworld:/, '')}`
    this.name = archetype.label
    this.description = archetype.description
    this.order = 40 + index
  }

  nodes(): MapGraphNode[] {
    return [
      root(64),
      node('n_shaper', shaperNode(this.archetype.id), 340, 180, { biome: 'temperate' }),
      node('n_coast', 'coast_pass', 630, 180),
      node('n_elev', 'elevation_pass', 920, 180),
      node('n_rivers', 'carve_path', 1210, 180, { fill: 'fresh_water' }),
      node('n_climate', 'climate', 1500, 180),
      output(1790, 240, this.name)
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_shaper.in',
      'n_shaper.terrain → n_coast.terrain',
      'n_coast.terrain → n_elev.terrain',
      'n_elev.terrain → n_rivers.in',
      'n_rivers.map → n_climate.in',
      'n_climate.out → n_out.map'
    )
  }
}

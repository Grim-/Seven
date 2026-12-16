import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { node, output, root, wires } from '../recipeParts'

export class SingleTileRecipe extends MapRecipeDef {
  readonly id = 'builtin:basic:single-tile'
  readonly name = 'Single Tile'
  readonly category = 'Basic'
  readonly order = 10
  readonly description = 'Every cell one Tile: Apply Mask writes the Tile everywhere, since its Mask is 1. Pick another Tile on the Tile node.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      node('n_all', 'value_float', 340, 420, { value: 1 }),
      node('n_tile', 'value_tile', 340, 600, { value: 'grass' }),
      node('n_fill', 'apply_mask', 640, 180),
      output(940, 180, 'Ground')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires('n_root.out → n_fill.in', 'n_all.value → n_fill.mask', 'n_tile.value → n_fill.fill', 'n_fill.out → n_out.map')
  }
}

registerMapRecipe(new SingleTileRecipe())

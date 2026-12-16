import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { node, output, wires } from '../recipeParts'

export class SingleStampRecipe extends MapRecipeDef {
  readonly id = 'builtin:stamp:single-island'
  readonly name = 'Singular Procedural Stamp'
  readonly category = 'Stamp'
  readonly order = 95
  readonly size = 32
  readonly seed = 'stamp-7'
  readonly description = 'Author a standalone procedural island, clearing, or keep stamp and arm it directly as a Map Editor brush.'

  nodes(): MapGraphNode[] {
    return [
      node('n_root', 'root', 160, 40, { size: [32, 32] }),
      node('n_stamp', 'stamp_blob', 160, 260, { size: [24, 24], roughness: [0.2, 0.45], scale: [0.1, 0.2] }),
      node('n_ca', 'automata_smooth_corners', 480, 260),
      node('n_place', 'stamp_apply', 800, 260, { fill: 'temperate' }),
      node('n_coast', 'coast_pass', 1100, 120, { roughness: [0, 0], minIsland: [0, 0] }),
      output(1400, 120, 'Procedural Stamp')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_stamp.mask → n_ca.in',
      'n_ca.out → n_place.mask',
      'n_root.out → n_place.base',
      'n_place.map → n_coast.terrain',
      'n_place.out → n_coast.terrain.land',
      'n_coast.terrain → n_out.map'
    )
  }
}

registerMapRecipe(new SingleStampRecipe())

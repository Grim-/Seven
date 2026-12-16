import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { node, output, root, shaperNode, wires } from '../recipeParts'

export class IslandCalderaRecipe extends MapRecipeDef {
  readonly id = 'builtin:hybrid:island-caldera'
  readonly name = 'Hybrid Island + Caldera'
  readonly category = 'Hybrid'
  readonly order = 90
  readonly seed = 'caldera-7'
  readonly description = 'A Temperate island with a scorched Desert caldera rim stamped on, and a fresh-water lagoon stamped into its heart, then raised into ridges.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      node('n_shaper', shaperNode('stamped'), 320, 140, { biome: 'temperate' }),
      node('n_rim', 'stamp_circular', 320, 420, { size: [30, 30], roughness: [0.25, 0.5] }),
      node('n_placeRim', 'stamp_apply', 610, 300, { fill: 'desert' }),
      node('n_lagoon', 'stamp_circular', 610, 560, { size: [18, 18], roughness: [0.25, 0.5] }),
      node('n_placeLagoon', 'stamp_apply', 900, 300, { fill: 'fresh_water' }),
      node('n_elev', 'elevation_pass', 1190, 220, { scale: [0.045, 0.08], peakHeight: [20, 30], ridgeBlend: [0.35, 0.65] }),
      node('n_climate', 'climate', 1480, 220),
      output(1770, 220, 'Caldera Island')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_shaper.in',
      'n_shaper.terrain → n_placeRim.base',
      'n_rim.mask → n_placeRim.mask',
      'n_placeRim.map → n_placeLagoon.base',
      'n_lagoon.mask → n_placeLagoon.mask',
      'n_placeLagoon.map → n_elev.terrain',
      'n_elev.terrain → n_climate.in',
      'n_climate.out → n_out.map'
    )
  }
}

registerMapRecipe(new IslandCalderaRecipe())

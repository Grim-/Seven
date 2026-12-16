import { EXPOSED_PORTS_KEY, type GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { VOLCANO_GRAPH, node, output, root, shaperNode, wires } from '../recipeParts'

export class VolcanoRecipe extends MapRecipeDef {
  readonly id = VOLCANO_GRAPH
  readonly name = 'Volcano'
  readonly category = 'Proof'
  readonly order = 109
  readonly description =
    'A Volcanic island whose height is a radial cone, sunk into a caldera near the middle and filled with Lava. The crater’s Radius and the Fill are exposed inputs and the Caldera an exposed output, so a Subgraph node running Volcano shows them beside its Map.'

  nodes(): MapGraphNode[] {
    return [
      root(64),
      node('n_land', shaperNode('stamped'), 340, 180, { biome: 'volcanic' }),
      node('n_cone', 'gradient_radial', 640, 420, { radius: 0.45, power: 1.5 }),
      node('n_peak', 'value_float', 640, 660, { value: 22 }),
      node('n_coneH', 'math_multiply', 940, 480),
      { ...node('n_crater', 'gradient_radial', 940, 840, { radius: 0.12 }, { [EXPOSED_PORTS_KEY]: ['radius'] }), label: 'Crater' },
      { ...node('n_rim', 'math_step', 1240, 840, { edge: 0.05 }, { [EXPOSED_PORTS_KEY]: ['out'] }), label: 'Caldera' },
      node('n_depth', 'value_float', 1240, 1060, { value: 30 }),
      node('n_dip', 'math_multiply', 1540, 900),
      node('n_caldera', 'math_subtract', 1840, 600),
      node('n_lava', 'apply_mask', 2140, 180, { fill: 'lava' }, { [EXPOSED_PORTS_KEY]: ['fill'] }),
      output(2740, 320, 'Volcano')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_land.in',
      'n_land.terrain → n_cone.in',
      'n_cone.out → n_coneH.a',
      'n_peak.value → n_coneH.b',
      'n_land.terrain → n_crater.in',
      'n_crater.out → n_rim.in',
      'n_rim.out → n_dip.a',
      'n_depth.value → n_dip.b',
      'n_coneH.out → n_caldera.a',
      'n_dip.out → n_caldera.b',
      'n_land.terrain → n_lava.in',
      'n_caldera.out → n_lava.in.height',
      'n_rim.out → n_lava.mask',
      'n_lava.out → n_out.map'
    )
  }
}

registerMapRecipe(new VolcanoRecipe())

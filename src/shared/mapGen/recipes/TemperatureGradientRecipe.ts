import type { GraphEdgeDoc } from '@shared/graphTypes'
import { MapRecipeDef, registerMapRecipe } from '@shared/extensions/mapGen/recipes'
import type { MapGraphNode } from '../../mapGraphs'
import { island, node, output, root, wires } from '../recipeParts'

export class TemperatureGradientRecipe extends MapRecipeDef {
  readonly id = 'builtin:proof:temperature-gradient'
  readonly name = 'Temperature × Gradient'
  readonly category = 'Proof'
  readonly order = 103
  readonly size = 80
  readonly description =
    'The map’s own Temperature, multiplied by a top-to-bottom gradient and lowered a little, is written back. The cold north freezes: snow on the ground, ice on rivers and shallows. The south keeps its grass.'

  nodes(): MapGraphNode[] {
    return [
      root(80),
      island(),
      node('n_climate', 'climate', 640, 180),
      node('n_grad', 'gradient_linear', 640, 520, { angle: 90 }),
      node('n_mul', 'math_multiply', 940, 400),
      node('n_cool', 'value_float', 940, 640, { value: 0.35 }),
      node('n_sub', 'math_subtract', 1240, 400),
      output(1540, 180, 'Temperature × Gradient')
    ]
  }

  edges(): GraphEdgeDoc[] {
    return wires(
      'n_root.out → n_land.in',
      'n_land.terrain → n_climate.in',
      'n_land.terrain → n_grad.in',
      'n_climate.out.temperature → n_mul.a',
      'n_grad.out → n_mul.b',
      'n_mul.out → n_sub.a',
      'n_cool.value → n_sub.b',
      'n_climate.out → n_out.map',
      'n_sub.out → n_out.map.temperature'
    )
  }
}

registerMapRecipe(new TemperatureGradientRecipe())

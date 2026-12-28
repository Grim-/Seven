import type { MapInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { A, B, MathNodeDef, UNIT, control } from '../kinds/MathNodeDef'

export class LerpNode extends MathNodeDef {
  readonly id = 'math_lerp'
  readonly label = 'Blend (Lerp)'
  readonly order = 206
  readonly does =
    'Mixes A toward B by Mix (0 = A, 1 = B). Maps blend every channel; Tiles and Biomes are shared out over the cells by Mix (at 0.3, 3 cells in 10 take B), so a gradient Mix gives a gradual edge.'
  readonly inputs: readonly MapInputSpec[] = [A, B, control('t', 'Mix', 0.5, UNIT)]

  apply([a, b, t]: readonly number[]): number {
    return a + (b - a) * t
  }
}

registerMapNode(new LerpNode())

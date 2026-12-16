import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { A, B, MathNodeDef, UNIT, control } from '../kinds/MathNodeDef'

export class LerpNode extends MathNodeDef {
  readonly id = 'math_lerp'
  readonly label = 'Lerp'
  readonly order = 206
  readonly does =
    'Mixes A toward B by T (0 = A, 1 = B). Maps blend every channel; Tiles and Biomes are shared out over the cells by T (at 0.3, 3 cells in 10 take B), so a gradient T gives a gradual edge.'
  readonly inputs: readonly GraphInputSpec[] = [A, B, control('t', 'T', 0.5, UNIT)]

  apply([a, b, t]: readonly number[]): number {
    return a + (b - a) * t
  }
}

registerMapNode(new LerpNode())

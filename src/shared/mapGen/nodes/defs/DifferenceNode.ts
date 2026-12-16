import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { A, B, MathNodeDef } from '../kinds/MathNodeDef'

export class DifferenceNode extends MathNodeDef {
  readonly id = 'math_difference'
  readonly label = 'Difference'
  readonly order = 207
  readonly does = '|A − B|.'
  readonly inputs: readonly GraphInputSpec[] = [A, B]

  apply([a, b]: readonly number[]): number {
    return Math.abs(a - b)
  }
}

registerMapNode(new DifferenceNode())

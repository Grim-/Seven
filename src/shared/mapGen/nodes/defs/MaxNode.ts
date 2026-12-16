import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { A, B, MathNodeDef } from '../kinds/MathNodeDef'

export class MaxNode extends MathNodeDef {
  readonly id = 'math_max'
  readonly label = 'Max'
  readonly order = 205
  readonly does = 'The highest input (shapes joined).'
  readonly grows = true
  readonly inputs: readonly GraphInputSpec[] = [A, B]

  apply(v: readonly number[]): number {
    return Math.max(...v)
  }
}

registerMapNode(new MaxNode())

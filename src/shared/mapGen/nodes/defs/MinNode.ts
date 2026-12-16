import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { A, B, MathNodeDef } from '../kinds/MathNodeDef'

export class MinNode extends MathNodeDef {
  readonly id = 'math_min'
  readonly label = 'Min'
  readonly order = 204
  readonly does = 'The lowest input (the overlap of shapes).'
  readonly grows = true
  readonly inputs: readonly GraphInputSpec[] = [A, B]

  apply(v: readonly number[]): number {
    return Math.min(...v)
  }
}

registerMapNode(new MinNode())

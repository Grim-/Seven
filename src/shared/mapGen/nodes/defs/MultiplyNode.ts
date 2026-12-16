import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { A, B, MathNodeDef } from '../kinds/MathNodeDef'

export class MultiplyNode extends MathNodeDef {
  readonly id = 'math_multiply'
  readonly label = 'Multiply'
  readonly order = 202
  readonly does = 'The product of every input (scale a value, or mask it).'
  readonly grows = true
  readonly inputs: readonly GraphInputSpec[] = [A, B]

  apply(v: readonly number[]): number {
    return v.reduce((s, x) => s * x, 1)
  }
}

registerMapNode(new MultiplyNode())

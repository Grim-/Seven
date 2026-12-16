import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { A, B, MathNodeDef } from '../kinds/MathNodeDef'

export class AddNode extends MathNodeDef {
  readonly id = 'math_add'
  readonly label = 'Add'
  readonly order = 200
  readonly does = 'The sum of every input.'
  readonly grows = true
  readonly inputs: readonly GraphInputSpec[] = [A, B]

  apply(v: readonly number[]): number {
    return v.reduce((s, x) => s + x, 0)
  }
}

registerMapNode(new AddNode())

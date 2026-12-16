import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { A, B, MathNodeDef } from '../kinds/MathNodeDef'

export class DivideNode extends MathNodeDef {
  readonly id = 'math_divide'
  readonly label = 'Divide'
  readonly order = 203
  readonly does = 'A ÷ B (0 where B is 0).'
  readonly inputs: readonly GraphInputSpec[] = [A, B]

  apply([a, b]: readonly number[]): number {
    return b === 0 ? 0 : a / b
  }
}

registerMapNode(new DivideNode())

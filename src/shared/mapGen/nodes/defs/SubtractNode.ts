import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { A, B, MathNodeDef } from '../kinds/MathNodeDef'

export class SubtractNode extends MathNodeDef {
  readonly id = 'math_subtract'
  readonly label = 'Subtract'
  readonly order = 201
  readonly does = 'A − B.'
  readonly inputs: readonly GraphInputSpec[] = [A, B]

  apply([a, b]: readonly number[]): number {
    return a - b
  }
}

registerMapNode(new SubtractNode())

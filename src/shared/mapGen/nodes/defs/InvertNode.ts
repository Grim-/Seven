import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { IN, MathNodeDef } from '../kinds/MathNodeDef'

export class InvertNode extends MathNodeDef {
  readonly id = 'math_invert'
  readonly label = 'Invert'
  readonly order = 210
  readonly does = '1 − In.'
  readonly inputs: readonly GraphInputSpec[] = [IN]

  apply([v]: readonly number[]): number {
    return 1 - v
  }
}

registerMapNode(new InvertNode())

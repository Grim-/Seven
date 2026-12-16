import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { IN, MathNodeDef, UNIT, control } from '../kinds/MathNodeDef'

export class StepNode extends MathNodeDef {
  readonly id = 'math_step'
  readonly label = 'Step'
  readonly order = 213
  readonly does = '1 where In is at or above Edge, else 0.'
  readonly inputs: readonly GraphInputSpec[] = [IN, control('edge', 'Edge', 0.5, UNIT)]

  apply([v, edge]: readonly number[]): number {
    return v >= edge ? 1 : 0
  }
}

registerMapNode(new StepNode())

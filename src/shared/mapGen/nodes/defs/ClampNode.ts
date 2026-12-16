import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { IN, MathNodeDef, control } from '../kinds/MathNodeDef'

export class ClampNode extends MathNodeDef {
  readonly id = 'math_clamp'
  readonly label = 'Clamp'
  readonly order = 209
  readonly does = 'Holds In between Min and Max.'
  readonly inputs: readonly GraphInputSpec[] = [IN, control('min', 'Min', 0), control('max', 'Max', 1)]

  apply([v, lo, hi]: readonly number[]): number {
    return Math.max(lo, Math.min(hi, v))
  }
}

registerMapNode(new ClampNode())

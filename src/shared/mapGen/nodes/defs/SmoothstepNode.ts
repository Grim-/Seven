import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { IN, MathNodeDef, UNIT, control } from '../kinds/MathNodeDef'

export class SmoothstepNode extends MathNodeDef {
  readonly id = 'math_smoothstep'
  readonly label = 'Smoothstep'
  readonly order = 214
  readonly does = 'Eases from 0 at Low to 1 at High.'
  readonly inputs: readonly GraphInputSpec[] = [IN, control('lo', 'Low', 0.4, UNIT), control('hi', 'High', 0.6, UNIT)]

  apply([v, lo, hi]: readonly number[]): number {
    const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo || 1e-6)))
    return t * t * (3 - 2 * t)
  }
}

registerMapNode(new SmoothstepNode())

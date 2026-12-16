import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { IN, MathNodeDef, control } from '../kinds/MathNodeDef'

export class PowerNode extends MathNodeDef {
  readonly id = 'math_power'
  readonly label = 'Power'
  readonly order = 211
  readonly does = 'In raised to Exponent (In below 0 counts as 0).'
  readonly inputs: readonly GraphInputSpec[] = [IN, control('exp', 'Exponent', 2, { min: 0, max: 8, step: 0.05 })]

  apply([v, e]: readonly number[]): number {
    return Math.pow(Math.max(0, v), e)
  }
}

registerMapNode(new PowerNode())

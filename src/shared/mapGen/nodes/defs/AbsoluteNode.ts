import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { IN, MathNodeDef } from '../kinds/MathNodeDef'

export class AbsoluteNode extends MathNodeDef {
  readonly id = 'math_abs'
  readonly label = 'Absolute'
  readonly order = 212
  readonly does = '|In|.'
  readonly inputs: readonly GraphInputSpec[] = [IN]

  apply([v]: readonly number[]): number {
    return Math.abs(v)
  }
}

registerMapNode(new AbsoluteNode())

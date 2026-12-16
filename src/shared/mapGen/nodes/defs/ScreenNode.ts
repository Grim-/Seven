import type { GraphInputSpec } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { A, B, MathNodeDef } from '../kinds/MathNodeDef'

export class ScreenNode extends MathNodeDef {
  readonly id = 'math_screen'
  readonly label = 'Screen'
  readonly order = 208
  readonly does = '1 − (1 − A)(1 − B)…: a soft join of 0..1 shapes.'
  readonly grows = true
  readonly inputs: readonly GraphInputSpec[] = [A, B]

  apply(v: readonly number[]): number {
    return 1 - v.reduce((s, x) => s * (1 - x), 1)
  }
}

registerMapNode(new ScreenNode())

import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ReduceNodeDef } from '../kinds/ReduceNodeDef'

export class LowestNode extends ReduceNodeDef {
  readonly id = 'reduce_min'
  readonly label = 'Lowest'
  readonly order = 241
  readonly does = 'The lowest value of any cell.'

  reduce(v: Float32Array): number {
    return v.reduce((m, x) => Math.min(m, x), Infinity)
  }
}

registerMapNode(new LowestNode())

import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ReduceNodeDef } from '../kinds/ReduceNodeDef'

export class HighestNode extends ReduceNodeDef {
  readonly id = 'reduce_max'
  readonly label = 'Highest'
  readonly order = 242
  readonly does = 'The highest value of any cell.'

  reduce(v: Float32Array): number {
    return v.reduce((m, x) => Math.max(m, x), -Infinity)
  }
}

registerMapNode(new HighestNode())

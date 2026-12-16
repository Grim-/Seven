import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ReduceNodeDef } from '../kinds/ReduceNodeDef'

export class AverageNode extends ReduceNodeDef {
  readonly id = 'reduce_average'
  readonly label = 'Average'
  readonly order = 240
  readonly does = 'The average over every cell.'

  reduce(v: Float32Array): number {
    return v.reduce((s, x) => s + x, 0) / Math.max(1, v.length)
  }
}

registerMapNode(new AverageNode())

import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ReduceNodeDef } from '../kinds/ReduceNodeDef'

export class LowestNode extends ReduceNodeDef {
  readonly id = 'reduce_min'
  readonly label = 'Lowest'
  readonly order = 241
  readonly does = 'The lowest value of any cell.'

  readonly start = Infinity

  add(value: number, cell: number): number {
    return Math.min(value, cell)
  }
}

registerMapNode(new LowestNode())

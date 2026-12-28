import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ReduceNodeDef } from '../kinds/ReduceNodeDef'

export class HighestNode extends ReduceNodeDef {
  readonly id = 'reduce_max'
  readonly label = 'Highest'
  readonly order = 242
  readonly does = 'The highest value of any cell.'

  readonly start = -Infinity

  add(value: number, cell: number): number {
    return Math.max(value, cell)
  }
}

registerMapNode(new HighestNode())

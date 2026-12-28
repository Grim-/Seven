import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ReduceNodeDef } from '../kinds/ReduceNodeDef'

export class AverageNode extends ReduceNodeDef {
  readonly id = 'reduce_average'
  readonly label = 'Average'
  readonly order = 240
  readonly does = 'The average over every cell.'

  readonly start = 0

  add(value: number, cell: number): number {
    return value + cell
  }

  finish(value: number, cells: number): number {
    return value / Math.max(1, cells)
  }
}

registerMapNode(new AverageNode())

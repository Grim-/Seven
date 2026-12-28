import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ReduceNodeDef } from '../kinds/ReduceNodeDef'

export class TotalNode extends ReduceNodeDef {
  readonly id = 'reduce_sum'
  readonly label = 'Total'
  readonly order = 243
  readonly does = 'Every cell added up (the area of a 0..1 shape, in tiles).'

  readonly start = 0

  add(value: number, cell: number): number {
    return value + cell
  }
}

registerMapNode(new TotalNode())

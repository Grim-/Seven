import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import type { Pieces } from 'agent_map_gen'
import { WholeShapeNodeDef } from '../kinds/WholeShapeNodeDef'

/** Per gathered pieces, its biggest one. */
const largestOf = new WeakMap<Pieces, number>()

export class KeepLargestNode extends WholeShapeNodeDef {
  readonly id = 'shape_keep_largest'
  readonly label = 'Keep Largest'
  readonly order = 164
  readonly does = 'Keeps only the biggest connected piece of the shape (0.5 or more counts as inside).'

  inside(value: number): boolean {
    return value >= 0.5
  }

  cell(value: number, piece: number, pieces: Pieces): number {
    let largest = largestOf.get(pieces)
    if (largest === undefined) largestOf.set(pieces, (largest = pieces.largest()))
    return piece >= 0 && piece === largest ? value : 0
  }
}

registerMapNode(new KeepLargestNode())

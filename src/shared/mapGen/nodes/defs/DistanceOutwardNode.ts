import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { DistanceNodeDef } from '../kinds/DistanceNodeDef'

export class DistanceOutwardNode extends DistanceNodeDef {
  readonly id = 'distance_outward'
  readonly label = 'Distance Outward'
  readonly order = 156
  readonly does = 'How far outside the shape each cell is: 0 at its edge, 1 at Max Distance out (0 inside).'

  measure(inside: boolean, _toOpen: number, toSolid: number, max: number): number {
    return inside ? 0 : Math.min(1, toSolid / max)
  }
}

registerMapNode(new DistanceOutwardNode())

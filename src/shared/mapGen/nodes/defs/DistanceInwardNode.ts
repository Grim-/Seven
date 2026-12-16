import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { DistanceNodeDef } from '../kinds/DistanceNodeDef'

export class DistanceInwardNode extends DistanceNodeDef {
  readonly id = 'distance_inward'
  readonly label = 'Distance Inward'
  readonly order = 155
  readonly does = 'How deep inside the shape each cell is: 0 at its edge, 1 at Max Distance in (0 outside).'

  measure(inside: boolean, toOpen: number, _toSolid: number, max: number): number {
    return inside ? Math.min(1, toOpen / max) : 0
  }
}

registerMapNode(new DistanceInwardNode())

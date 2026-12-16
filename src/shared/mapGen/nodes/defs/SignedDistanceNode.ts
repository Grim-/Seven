import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { DistanceNodeDef } from '../kinds/DistanceNodeDef'

export class SignedDistanceNode extends DistanceNodeDef {
  readonly id = 'distance_signed'
  readonly label = 'Signed Distance'
  readonly order = 157
  readonly does = 'Both sides at once: 0.5 at the shape’s edge, rising to 1 Max Distance inside, falling to 0 Max Distance outside.'

  measure(inside: boolean, toOpen: number, toSolid: number, max: number): number {
    return Math.max(0, Math.min(1, 0.5 + (inside ? toOpen : -toSolid) / (max * 2)))
  }
}

registerMapNode(new SignedDistanceNode())

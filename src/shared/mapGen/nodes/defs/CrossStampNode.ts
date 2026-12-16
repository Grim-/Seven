import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { StampNodeDef } from '../kinds/StampNodeDef'

export class CrossStampNode extends StampNodeDef {
  readonly id = 'stamp_cross'
  readonly label = 'Cross Stamp'
  readonly order = 32
  readonly shape = 'cross'
  readonly does = 'A cross: a crossroads, a plus-shaped keep.'
}

registerMapNode(new CrossStampNode())

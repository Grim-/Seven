import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { StampNodeDef } from '../kinds/StampNodeDef'

export class CircleStampNode extends StampNodeDef {
  readonly id = 'stamp_circular'
  readonly label = 'Circle Stamp'
  readonly order = 31
  readonly shape = 'circular'
  readonly does = 'A circle with a rough edge: a caldera, a crater, a round lake.'
}

registerMapNode(new CircleStampNode())

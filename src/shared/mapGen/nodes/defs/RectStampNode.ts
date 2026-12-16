import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { StampNodeDef } from '../kinds/StampNodeDef'

export class RectStampNode extends StampNodeDef {
  readonly id = 'stamp_rectangle'
  readonly label = 'Rect Stamp'
  readonly order = 33
  readonly shape = 'rectangle'
  readonly does = 'A rectangle with a rough edge: a field, a courtyard.'
}

registerMapNode(new RectStampNode())

import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { FloodNodeDef } from '../kinds/FloodNodeDef'

export class FloodBelowNode extends FloodNodeDef {
  readonly id = 'flood_below'
  readonly label = 'Flood Below Level'
  readonly order = 141
  readonly mode = 'below'
  readonly floods = 'Floods everything of Ground below Level'
  readonly hasLevel = true
}

registerMapNode(new FloodBelowNode())

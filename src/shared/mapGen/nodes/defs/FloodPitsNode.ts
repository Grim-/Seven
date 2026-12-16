import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { FloodNodeDef } from '../kinds/FloodNodeDef'

export class FloodPitsNode extends FloodNodeDef {
  readonly id = 'flood_pits'
  readonly label = 'Flood Pits'
  readonly order = 140
  readonly mode = 'depressions'
  readonly floods = 'Floods every pit of Ground up to where it would spill'
}

registerMapNode(new FloodPitsNode())

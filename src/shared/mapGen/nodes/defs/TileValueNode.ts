import type { GraphValue } from '@shared/graphTypes'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ValueNodeDef } from '../kinds/ValueNodeDef'

export class TileValueNode extends ValueNodeDef {
  readonly id = 'value_tile'
  readonly label = 'Tile'
  readonly icon = 'Square'
  readonly order = 10
  readonly does = 'One Tile: the Fill of a stamp or path (a constant Biome), compare with it, or read its walkability, move cost, heat and colour.'
  readonly valueType = 'tile'
  readonly value: GraphValue = { kind: 'tile', code: 0 }
}

registerMapNode(new TileValueNode())

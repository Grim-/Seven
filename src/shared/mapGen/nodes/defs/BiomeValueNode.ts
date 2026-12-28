import { biomeMainTile, type GraphValue } from '@shared/graphTypes'
import { biomeOfCode } from '@shared/extensions/mapGen/materials'
import { registerMapNode } from '@shared/extensions/mapGen/nodes'
import { ValueNodeDef } from '../kinds/ValueNodeDef'

export class BiomeValueNode extends ValueNodeDef {
  readonly id = 'value_biome'
  readonly label = 'Biome'
  readonly icon = 'Trees'
  readonly order = 11
  readonly does = 'One Biome: what a generator, stamp, path or shape is, or read its code and main Tile.'
  readonly valueType = 'biome'

  /** None, with its main Tile as the Biome registry has it now. */
  get value(): GraphValue {
    return { kind: 'biome', id: 0, main: biomeMainTile(biomeOfCode(0)) }
  }
}

registerMapNode(new BiomeValueNode())

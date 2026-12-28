import { hasBlendTiles } from '@shared/tilesetBlend'
import { TilesetResolverDef, type TilesetResolverInput } from '../types'
import { registerTilesetResolver } from '../registry'

/** Tilesets whose picture lists blend tiles (each tile's four corner terrains). */
export class WangTilesetResolver extends TilesetResolverDef {
  readonly id = 'wang-4corner'
  readonly label = 'Wangset 4-Corner Auto-Tile'
  readonly order = 10
  readonly supportsAutoTile = true

  canHandle({ atlas }: TilesetResolverInput): boolean {
    return Boolean(atlas?.blend && hasBlendTiles(atlas.blend))
  }
}

registerTilesetResolver(new WangTilesetResolver())

import type { Tileset } from '@shared/maps'
import { TilesetResolverDef } from '../types'
import { registerTilesetResolver } from '../registry'

export class WangTilesetResolver extends TilesetResolverDef {
  readonly id = 'wang-4corner'
  readonly label = 'Wangset 4-Corner Auto-Tile'
  readonly order = 10
  readonly supportsAutoTile = true

  canHandle(tileset: Pick<Tileset, 'count' | 'name' | 'resolver' | 'wangAssetId'>): boolean {
    if (tileset.resolver) return tileset.resolver === this.id
    if (tileset.wangAssetId) return true
    return tileset.count >= 15000 || tileset.name.toLowerCase().includes('terrain')
  }

  override defaultGid(tileset: Pick<Tileset, 'first'>): number {
    return 15657 + tileset.first
  }
}

registerTilesetResolver(new WangTilesetResolver())

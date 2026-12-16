import type { Tileset } from '@shared/maps'
import { TilesetResolverDef } from '../types'
import { registerTilesetResolver } from '../registry'

export class GridTilesetResolver extends TilesetResolverDef {
  readonly id = 'plain-grid'
  readonly label = 'Standard PNG Grid'
  readonly order = 999
  readonly supportsAutoTile = false

  canHandle(): boolean {
    return true
  }

  override defaultGid(tileset: Pick<Tileset, 'first'>): number {
    return tileset.first
  }
}

registerTilesetResolver(new GridTilesetResolver())

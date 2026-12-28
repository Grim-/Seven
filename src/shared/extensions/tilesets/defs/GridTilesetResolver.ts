import { TilesetResolverDef } from '../types'
import { registerTilesetResolver } from '../registry'

/** Any sheet: each tile placed as it is, no blending. */
export class GridTilesetResolver extends TilesetResolverDef {
  readonly id = 'plain-grid'
  readonly label = 'Standard PNG Grid'
  readonly order = 999
  readonly supportsAutoTile = false

  canHandle(): boolean {
    return true
  }
}

registerTilesetResolver(new GridTilesetResolver())

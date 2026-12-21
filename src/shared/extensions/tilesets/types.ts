import type { Tileset } from '@shared/maps'
import type { RegisteredExtension } from '../registry'

/**
 * Base class for modular Tileset Resolvers (Wangset 4-corner, 47-Blob, Plain PNG Grid, etc.).
 * Extend `TilesetResolverDef` and call `registerTilesetResolver(new MyResolver())`.
 */
export abstract class TilesetResolverDef implements RegisteredExtension {
  abstract readonly id: string
  abstract readonly label: string
  readonly order: number = 100
  readonly supportsAutoTile: boolean = false

  abstract canHandle(tileset: Pick<Tileset, 'count' | 'name' | 'resolver' | 'wangAssetId'>): boolean

  defaultGid(tileset: Pick<Tileset, 'first' | 'count' | 'name' | 'resolver' | 'wangAssetId'>): number {
    return tileset.first
  }
}

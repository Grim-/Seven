import type { Tileset } from '@shared/maps'
import type { SpriteAtlasMeta } from '@shared/spriteAtlas'
import type { RegisteredExtension } from '../registry'

/** What a resolver is chosen by: the map's tileset entry and its picture's data. */
export type TilesetResolverInput = { tileset: Pick<Tileset, 'resolver'>; atlas: SpriteAtlasMeta | null | undefined }

/**
 * Base class for modular Tileset Resolvers (Wangset 4-corner, 47-Blob, Plain PNG Grid, etc.), chosen by the
 * tileset picture's own data. Extend `TilesetResolverDef` and call `registerTilesetResolver(new MyResolver())`.
 */
export abstract class TilesetResolverDef implements RegisteredExtension {
  abstract readonly id: string
  abstract readonly label: string
  readonly order: number = 100
  readonly supportsAutoTile: boolean = false

  abstract canHandle(input: TilesetResolverInput): boolean
}

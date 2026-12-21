import type { Tileset } from '@shared/maps'
import { ExtensionRegistry } from '../registry'
import type { TilesetResolverDef } from './types'

export const tilesetResolverRegistry = new ExtensionRegistry<TilesetResolverDef>('tilesetResolvers')

export function registerTilesetResolver(resolver: TilesetResolverDef, ownerId?: string | null): () => void {
  return tilesetResolverRegistry.register(resolver, ownerId ?? null)
}

export function resolveTilesetHandler(
  tileset: Pick<Tileset, 'count' | 'name' | 'resolver' | 'wangAssetId'> | null | undefined
): TilesetResolverDef | undefined {
  if (!tileset) return undefined
  return tilesetResolverRegistry.list().find((r) => r.canHandle(tileset))
}

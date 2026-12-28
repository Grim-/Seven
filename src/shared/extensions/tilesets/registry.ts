import { ExtensionRegistry } from '../registry'
import type { TilesetResolverDef, TilesetResolverInput } from './types'

export const tilesetResolverRegistry = new ExtensionRegistry<TilesetResolverDef>('tilesetResolvers')

export function registerTilesetResolver(resolver: TilesetResolverDef, ownerId?: string | null): () => void {
  return tilesetResolverRegistry.register(resolver, ownerId ?? null)
}

/** The resolver a tileset's own data asks for: its named `resolver`, else the first that handles its picture's data. */
export function resolveTilesetHandler(input: TilesetResolverInput | null | undefined): TilesetResolverDef | undefined {
  if (!input) return undefined
  const named = input.tileset.resolver
  if (named) return tilesetResolverRegistry.list().find((r) => r.id === named)
  return tilesetResolverRegistry.list().find((r) => r.canHandle(input))
}

import { TilesetResolverDef, registerTilesetResolver, tilesetResolverRegistry } from '@shared/extensions/tilesets'
import { scriptSdkParts } from '../scriptSdkParts'

scriptSdkParts.register(
  {
    id: 'tilesets',
    offer: (ownerId) => ({
      TilesetResolverDef,
      registerTilesetResolver: (resolver: TilesetResolverDef) => registerTilesetResolver(resolver, ownerId)
    }),
    clear: (ownerId) => void tilesetResolverRegistry.unregisterByOwner(ownerId)
  },
  'builtin'
)

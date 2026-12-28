import { Store } from 'lucide-react'
import type { ShopPieceView } from '@shared/game/views'
import { usePlayMode } from '../../state/playModeStore'
import { registerPieceView } from '../registry'

registerPieceView<ShopPieceView>(
  {
    id: 'shop',
    icon: Store,
    open: ({ view, where, hostName }) => {
      const shop = view.provider
      const title = shop.shopTitle || hostName || 'Shop'
      const merchantSheet = where.kind === 'held' ? (where.sheet ?? null) : null
      const sourceId = where.kind === 'object' ? `${where.mapId}:${where.object.id}` : (merchantSheet || 'shop')
      const shopKey = `${sourceId}:${shop.tableId || title.toLowerCase().replace(/\s+/g, '_')}`
      usePlayMode.getState().enterShop({
        shopKey,
        merchantSheet,
        title,
        tableId: shop.tableId,
        buyRate: shop.buyRate,
        sellRate: shop.sellRate,
        returnTo: 'explore'
      })
    }
  },
  'builtin'
)

import { usePlayMode } from '../state/playModeStore'
import { registerViewAct } from './registry'

registerViewAct('open_shop', (data, { title, token }) => {
  const shopTitle = String(data.title ?? '').trim() || title || 'Shop'
  const tableId = String(data.table ?? '').trim()
  const merchantSheet =
    typeof data.merchantSheet === 'string' && data.merchantSheet.trim()
      ? data.merchantSheet.trim()
      : (token?.visitor.sheet ?? null)
  const shopKey =
    typeof data.shopKey === 'string' && data.shopKey.trim()
      ? data.shopKey.trim()
      : `${merchantSheet || 'shop'}:${tableId || shopTitle.toLowerCase().replace(/\s+/g, '_')}`
  usePlayMode.getState().enterShop({
    shopKey,
    merchantSheet,
    title: shopTitle,
    tableId,
    buyRate: Number.isFinite(Number(data.buyRate)) ? Number(data.buyRate) : 1,
    sellRate: Number.isFinite(Number(data.sellRate)) ? Number(data.sellRate) : 0.5,
    intro: typeof data.intro === 'string' ? data.intro : '',
    backdropImage: typeof data.backdropImage === 'string' ? data.backdropImage : null,
    returnTo: 'explore'
  })
})

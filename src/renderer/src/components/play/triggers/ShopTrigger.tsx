import { usePlayMode } from '../state/playModeStore'
import { registerTriggerUi } from './registry'

registerTriggerUi('shop', {
  run: (trigger) => {
    const v = trigger.values
    const stock = Array.isArray(v.stock) ? (v.stock as string[]) : []
    usePlayMode.getState().enterShop({
      shopKey: `trigger:${trigger.id}`,
      merchantSheet: null,
      title: trigger.name || 'Shop',
      tableId: typeof v.table === 'string' ? v.table : '',
      staticStock: stock,
      buyRate: Number.isFinite(Number(v.buyRate)) ? Number(v.buyRate) : 1,
      sellRate: Number.isFinite(Number(v.sellRate)) ? Number(v.sellRate) : 0.5,
      intro: String(v.text ?? ''),
      returnTo: 'explore'
    })
  }
})

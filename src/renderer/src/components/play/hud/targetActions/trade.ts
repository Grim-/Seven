import { Store } from 'lucide-react'
import { registerTargetAction } from './registry'

registerTargetAction({
  id: 'trade',
  rank: 20,
  icon: Store,
  tone: 'accent',
  menu: true,
  label: () => 'Browse Wares',
  short: () => 'Trade',
  offered: ({ alive, on, npc, roles }) =>
    Boolean(alive && on.trade && npc && roles.merchant?.enabled && (roles.merchant.tableId || roles.merchant.staticStock?.length || npc.lootTableId)),
  run: ({ on, npc }) => {
    if (npc) on.trade?.(npc)
  }
})

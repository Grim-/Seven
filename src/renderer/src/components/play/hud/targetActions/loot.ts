import { PackageOpen } from 'lucide-react'
import { remainsOf } from '@shared/game/components'
import { registerTargetAction } from './registry'

registerTargetAction({
  id: 'loot',
  rank: 60,
  icon: PackageOpen,
  tone: 'accent',
  menu: false,
  title: 'Loot fallen body',
  label: () => 'Loot',
  short: () => 'Loot',
  offered: ({ on, alive, game, catalog }) => Boolean(on.loot && !alive && remainsOf(game, catalog).lootable),
  run: ({ on }) => on.loot?.()
})

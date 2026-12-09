import { PackageOpen } from 'lucide-react'
import { resolveMortality } from '@shared/game/components'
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
  offered: ({ on, alive, game, catalog, isCreature }) => Boolean(on.loot && !alive && resolveMortality(game, catalog, { isSpawnedCreature: isCreature }).lootable),
  run: ({ on }) => on.loot?.()
})

import { Swords } from 'lucide-react'
import { registerTargetAction } from './registry'

registerTargetAction({
  id: 'fight',
  rank: 70,
  icon: Swords,
  tone: 'danger',
  menu: true,
  title: 'Engage in combat',
  label: () => 'Engage in Combat',
  short: () => 'Fight',
  offered: ({ on, alive, isPartyMember }) => Boolean(on.engage && alive && !isPartyMember),
  run: ({ on }) => on.engage?.()
})

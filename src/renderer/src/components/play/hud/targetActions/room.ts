import { BedDouble } from 'lucide-react'
import { registerTargetAction } from './registry'

registerTargetAction({
  id: 'room',
  rank: 30,
  icon: BedDouble,
  tone: 'cyan',
  menu: true,
  label: () => 'Take a Room',
  short: () => 'Room',
  offered: ({ alive, on, npc, roles }) => Boolean(alive && on.inn && npc && roles.innkeeper?.enabled),
  run: ({ on, npc }) => {
    if (npc) on.inn?.(npc)
  }
})

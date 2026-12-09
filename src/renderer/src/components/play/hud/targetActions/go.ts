import { Footprints } from 'lucide-react'
import { registerTargetAction } from './registry'

registerTargetAction({
  id: 'go',
  rank: 40,
  icon: Footprints,
  tone: 'quiet',
  menu: true,
  title: 'Walk over to them',
  label: () => 'Walk Over',
  short: () => 'Go',
  offered: ({ on }) => Boolean(on.approach),
  run: ({ on }) => on.approach?.()
})

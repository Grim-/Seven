import { Eye } from 'lucide-react'
import { registerTargetAction } from './registry'

registerTargetAction({
  id: 'sheet',
  rank: 50,
  icon: Eye,
  tone: 'quiet',
  menu: true,
  title: 'Inspect character sheet',
  label: () => 'Inspect Sheet',
  short: () => 'Sheet',
  offered: ({ on }) => Boolean(on.inspect),
  run: ({ on }) => on.inspect?.()
})

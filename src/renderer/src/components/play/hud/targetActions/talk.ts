import { MessageSquare } from 'lucide-react'
import { registerTargetAction } from './registry'

registerTargetAction({
  id: 'talk',
  rank: 10,
  icon: MessageSquare,
  tone: 'primary',
  menu: true,
  label: (ctx) => (ctx.alive ? 'Talk' : 'Examine Body'),
  short: (ctx) => (ctx.alive ? 'Talk' : 'Examine'),
  offered: (ctx) => Boolean(ctx.on.talk && (!ctx.isCreature || ctx.roles.talkable?.allowWhenCreature)),
  run: (ctx) => ctx.on.talk?.()
})

import { Radio } from 'lucide-react'
import { Communicator } from '@shared/game/components'
import { registerVerbRunner } from './registry'

registerVerbRunner('contact', Communicator, {
  icon: Radio,
  available: (ctx) => Boolean(ctx.onOpenScreen),
  run: ({ onOpenScreen }) => onOpenScreen?.('communicator')
})

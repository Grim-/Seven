import { Ship } from 'lucide-react'
import { Vessel } from '@shared/game/components'
import { engine } from '../../../lib/ipc'
import { inPlay } from './inPlay'
import { registerVerbRunner } from './registry'

registerVerbRunner('board', Vessel, {
  icon: Ship,
  runHeld: ({ body, name }) => inPlay(name, (world) => engine('voyage.board', { world, vessel: body }))
})

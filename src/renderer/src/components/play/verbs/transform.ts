import { Repeat, Undo2 } from 'lucide-react'
import { Forms } from '@shared/game/components'
import { engine } from '../../../lib/ipc'
import { inPlay } from './inPlay'
import { registerVerbRunner } from './registry'

const change = (body: string, form: string | null): Promise<void> => inPlay('Transform', (world) => engine('forms.change', { world, body, form }))

registerVerbRunner('transform', Forms, {
  icon: Repeat,
  runHeld: ({ body }, _forms, verb) => change(body, verb.subject ?? null)
})

registerVerbRunner('revert', Forms, {
  icon: Undo2,
  runHeld: ({ body }) => change(body, null)
})

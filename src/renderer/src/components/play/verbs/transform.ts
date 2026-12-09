import { Repeat, Undo2 } from 'lucide-react'
import { Forms } from '@shared/game/components'
import { engine } from '../../../lib/ipc'
import { toast } from '../../../store/toasts'
import { useGameState } from '../state/gameStateStore'
import { registerVerbRunner } from './registry'

async function change(body: string, form: string | null): Promise<void> {
  const world = useGameState.getState().world
  if (!world) return toast.error('Transform', 'No game is in play.')
  await engine('forms.change', { world, body, form }).catch((err: unknown) => toast.error('Transform', err instanceof Error ? err.message : String(err)))
}

registerVerbRunner('transform', Forms, {
  icon: Repeat,
  runHeld: ({ body }, _forms, verb) => change(body, verb.subject ?? null)
})

registerVerbRunner('revert', Forms, {
  icon: Undo2,
  runHeld: ({ body }) => change(body, null)
})

import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { useGameState } from '../state/gameStateStore'

export async function inPlay(title: string, run: (world: string) => Promise<unknown>): Promise<void> {
  const world = useGameState.getState().world
  if (!world) return toast.error(title, 'No game is in play.')
  await run(world).catch(failed(title))
}

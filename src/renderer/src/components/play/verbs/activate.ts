import { Sparkles } from 'lucide-react'
import { EmitEvent } from '@shared/game/components'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { playViewEvents } from '../viewActs/registry'
import { registerVerbRunner, type VerbRunContext } from './registry'

export async function runObjectPieces({ world, mapId, character, object, linkPath }: VerbRunContext): Promise<void> {
  const outcome = await engine('effects.run', {
    user: character ? { sheet: character } : null,
    target: { placed: { map: mapId, id: object.id } },
    defs: object.comps,
    linkPath,
    world
  })
  if (outcome.lines.length) toast.info(object.name, outcome.lines.join(' '))
  await playViewEvents(outcome.view, object.name, world)
}

registerVerbRunner(EmitEvent.activate.id, EmitEvent, {
  icon: Sparkles,
  run: ctx => runObjectPieces(ctx).catch(failed('Could not activate ' + ctx.object.name))
})

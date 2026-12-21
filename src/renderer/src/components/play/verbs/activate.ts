import { DoorOpen, Film, Flame, PackageOpen, Sparkles, Store, Swords } from 'lucide-react'
import { EmitEvent, WorldPiece } from '@shared/game/components'
import type { Component, ComponentDef, ComponentRecord } from '@shared/game/core'
import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { playViewEvents } from '../viewActs/registry'
import { registerVerbRunner, type VerbRunContext } from './registry'

function recordToDef(r: ComponentRecord): ComponentDef {
  return {
    type: r.type,
    ...r.params,
    comps: r.comps.map(recordToDef)
  }
}

const compDefOf = (comp: Component): ComponentDef => recordToDef(comp.toJSON())

export async function runObjectPieces(
  { world, mapId, character, object, linkPath }: VerbRunContext,
  defs: ComponentDef[] = object.comps ?? []
): Promise<void> {
  const outcome = await engine('effects.run', {
    user: character ? { sheet: character } : null,
    target: { placed: { map: mapId, id: object.id } },
    defs,
    linkPath,
    world
  })
  if (outcome.lines.length) toast.info(object.name, outcome.lines.join(' '))
  await playViewEvents(outcome.view, object.name, world)
}

const runSingleWorldPiece = (ctx: VerbRunContext, comp: WorldPiece) =>
  runObjectPieces(ctx, [compDefOf(comp)]).catch(failed('Could not activate ' + ctx.object.name))

registerVerbRunner(EmitEvent.activate.id, EmitEvent, {
  icon: Sparkles,
  run: (ctx) => runObjectPieces(ctx).catch(failed('Could not activate ' + ctx.object.name))
})

registerVerbRunner('world.openShop', WorldPiece, { icon: Store, run: runSingleWorldPiece })
registerVerbRunner('world.openStoryboard', WorldPiece, { icon: Film, run: runSingleWorldPiece })
registerVerbRunner('world.travel', WorldPiece, { icon: DoorOpen, run: runSingleWorldPiece })
registerVerbRunner('world.rest', WorldPiece, { icon: Flame, run: runSingleWorldPiece })
registerVerbRunner('world.loot', WorldPiece, { icon: PackageOpen, run: runSingleWorldPiece })
registerVerbRunner('world.combat', WorldPiece, { icon: Swords, run: runSingleWorldPiece })
registerVerbRunner(WorldPiece.activate.id, WorldPiece, { icon: Sparkles, run: runSingleWorldPiece })

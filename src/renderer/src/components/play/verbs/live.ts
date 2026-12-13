import { MapTrigger } from '@shared/game/components'
import { createComponents, verbLabel } from '@shared/game/core'
import { mapObjects } from '@shared/maps'
import type { ReadyTargetAction } from '../hud/targetActions/registry'
import { currentWorldView } from '../viewActs/registry'
import { runnableVerbs } from './index'

interface LiveAction {
  id: string
  label: string
  run: (path?: string[]) => void | Promise<void>
}

const targets = new Set<{ world: string; ids: string[]; actions: ReadyTargetAction[] }>()

export function exposeTarget(world: string, id: string, sheet: string | null | undefined, actions: ReadyTargetAction[]) {
  const entry = { world, ids: sheet ? [id, sheet] : [id], actions }
  targets.add(entry)
  return () => { targets.delete(entry) }
}

export function liveActions(world: string, thing: string, actor?: string | null, linkPath: string[] = []): LiveAction[] {
  const host = currentWorldView()
  if (!host || host.world !== world) return []
  const object = mapObjects(host.map.layers).find(o => o.id === thing)
  if (object) {
    const ctx = { world, linkPath, mapId: host.map.id, character: actor ?? host.player, object, onOpenScreen: host.onOpenScreen }
    return runnableVerbs(createComponents(object.comps), ctx).map(({ verb, label, run }) => ({ id: verb.key ?? verb.id, label, run }))
  }
  const trigger = host.triggers.find(t => t.id === thing)
  if (trigger) {
    if (trigger.once && host.save?.used.includes(trigger.id)) return []
    if (trigger.hiddenIfFlag && host.save?.flags[trigger.hiddenIfFlag]) return []
    const verb = MapTrigger.interaction
    return [{
      id: verb.id,
      label: verbLabel(verb, trigger.name),
      run: async (path = []) => { await host.activate(trigger, actor ?? host.player ?? '', path) }
    }]
  }
  const target = [...targets].find(t => t.world === world && t.ids.includes(thing))
  return (target?.actions ?? []).map(({ action, label, run }) => ({ id: action.id, label, run }))
}

export async function doVerb(world: string, thing: string, verb: string, path: string[] = [], actor?: string | null) {
  const action = liveActions(world, thing, actor, path).find(a => a.id === verb)
  if (!action) throw new Error('That action is unavailable.')
  await action.run(path)
  return action.label
}

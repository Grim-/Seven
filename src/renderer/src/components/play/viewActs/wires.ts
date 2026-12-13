import { cleanStoryboardBinding } from '@shared/game/storyboards'
import { runPlayStoryboard } from '../storyboard/runPlayStoryboard'
import { doVerb } from '../verbs/live'
import { registerViewAct } from './registry'

const pathOf = (data: Record<string, unknown>) => Array.isArray(data.path) ? data.path.map(String) : []
const actorOf = (data: Record<string, unknown>, player: string | null) => typeof data.actorSheet === 'string' ? data.actorSheet : player

registerViewAct('do_verb', (data, { host }) => {
  if (data.map && data.map !== host.map.id) throw new Error('The object is on another map.')
  return doVerb(host.world, String(data.id), String(data.verb), pathOf(data), actorOf(data, host.player))
})

registerViewAct('wire_body', (data, { host, title }) => {
  if (!data.binding || typeof data.binding !== 'object') throw new Error('Missing wire storyboard.')
  const map = String(data.map)
  const id = String(data.id)
  return runPlayStoryboard({
    world: host.world, title, binding: cleanStoryboardBinding(data.binding as Record<string, unknown>, host.world, id),
    actorSheet: actorOf(data, host.player), caster: { placed: { map, id } },
    linkPath: pathOf(data)
  })
})

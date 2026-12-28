import { cleanPropertyOverrides } from '@shared/graphTypes'
import type { Storyboard } from '@shared/game/storyboards'
import { runPlayStoryboard } from '../storyboard/runPlayStoryboard'
import { registerViewAct } from './registry'

registerViewAct('open_storyboard', (data, { host, title }) => {
  const storyboardId = String(data.storyboardId ?? '').trim()
  const graph = (data.graph as Storyboard | null | undefined) ?? null
  if (!storyboardId && !graph) return
  const propertyOverrides = cleanPropertyOverrides(data.propertyOverrides)
  const subInputs = (data.subInputs as Record<string, string> | null | undefined) ?? undefined
  return runPlayStoryboard({
    world: host.world,
    title,
    binding: { storyboardId: storyboardId || undefined, propertyOverrides, subInputs, graph },
    actorSheet: host.player
  })
})

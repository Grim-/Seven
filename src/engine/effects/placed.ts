import { triggerSignalDef } from '@shared/game/triggers'
import { mapObjects } from '@shared/maps'
import { thingsInSpaces } from '@shared/mapLayers/completeMap'
import type { ComponentDef } from '@shared/game/core'
import { worlds } from '../worlds/store'

export interface PlacedThing {
  id: string
  name: string
  comps: ComponentDef[]
  owner: string | null
  description?: string
  image?: string
}

/** Everything placed on a world's own copy of a map that lives as a thing in play: its triggers and its map objects. */
export function placedThings(world: string, map: string): PlacedThing[] {
  const use = worlds.outlineUse(world, map)
  if (!use) return []
  return [
    ...thingsInSpaces(use.instance, 'triggers').map((t) => ({ id: t.id, name: t.name, comps: [triggerSignalDef(t)], owner: null })),
    ...mapObjects(use.instance.layers).map((o) => ({
      id: o.id,
      name: o.name,
      comps: o.comps ?? [],
      owner: o.owner ?? null,
      ...(o.description ? { description: o.description } : {}),
      ...(o.image ? { image: o.image } : {})
    }))
  ]
}

export function placedThing(world: string, map: string, id: string): PlacedThing | null {
  return placedThings(world, map).find((t) => t.id === id) ?? null
}

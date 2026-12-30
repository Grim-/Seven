import { placedRefOf } from '@shared/effects'
import { whereIs } from '@shared/game/crossing/cameFrom'
import { triggerSignalDef } from '@shared/game/triggers'
import { mapObjects, objectSpot, type MapData, type MapSpot, type WorldSpot } from '@shared/maps'
import { spaceHolding, thingsInSpaces } from '@shared/mapLayers/completeMap'
import { boundsCenter, shapeBounds } from '@shared/shapes'
import type { ComponentDef } from '@shared/game/core'
import { saveInPlay } from '../worlds/playLayer'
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
  return use ? thingsPlacedOn(use.instance) : []
}

/** `placedThings` of a map already in hand. */
export function thingsPlacedOn(map: MapData): PlacedThing[] {
  return [
    ...thingsInSpaces(map, 'triggers').map((t) => ({ id: t.id, name: t.name, comps: [triggerSignalDef(t)], owner: null })),
    ...mapObjects(map.layers).map((o) => ({
      id: o.id,
      name: o.name,
      comps: o.comps ?? [],
      owner: o.owner ?? null,
      ...(o.description ? { description: o.description } : {}),
      ...(o.image ? { image: o.image } : {})
    }))
  ]
}

/** Where a placed thing is: its map layer and its middle there. */
export function placedSpot(world: string, map: string, id: string): MapSpot | null {
  const instance = worlds.outlineUse(world, map)?.instance
  if (!instance) return null
  const object = mapObjects(instance.layers).find((o) => o.id === id)
  if (object) return objectSpot(instance, object)
  const trigger = thingsInSpaces(instance, 'triggers').find((t) => t.id === id)
  const space = trigger && spaceHolding(instance, 'triggers', id)
  return space ? { layer: space.id, at: boundsCenter(shapeBounds(trigger.shape)) } : null
}

/** Where anything in play is, by its one id (`thingIdOf`): a character, a creature or something placed; null off every map. */
export function thingSpot(world: string, id: string): WorldSpot | null {
  const at = placedRefOf(id)
  if (at) {
    const spot = placedSpot(world, at.map, at.id)
    return spot && { map: at.map, ...spot }
  }
  const save = id ? saveInPlay(world, true) : null
  return save ? whereIs(save, id) : null
}

/** The tile next to the first of these that is on a map; null when none is. */
export function spotBeside(world: string, ids: readonly (string | null)[]): WorldSpot | null {
  for (const id of ids) {
    const spot = id ? thingSpot(world, id) : null
    const tile = spot && worlds.outlineUse(world, spot.map)?.instance.tile
    if (spot && tile) return { ...spot, at: { x: spot.at.x + tile.w, y: spot.at.y } }
  }
  return null
}

export function placedThing(world: string, map: string, id: string): PlacedThing | null {
  return placedThings(world, map).find((t) => t.id === id) ?? null
}

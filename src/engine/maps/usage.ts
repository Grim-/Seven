import { placeSpot } from '@shared/maps'
import type { WorldMapOutline } from '@shared/mapLayers'
import { WorldError, worlds } from '../worlds/store'
import { maps } from './store'

/** Where the Places on every world's copies of a Map Studio map are, by copy; with a world, those on that one of its own maps. */
export function mapSpawns(map: string, inWorld: string | null = null) {
  return (inWorld ? [worlds.meta(inWorld)] : worlds.usingMap(map)).flatMap(world =>
    worlds.outlineUses(world.id).filter(use => (inWorld ? use.map : use.template) === map).flatMap(use =>
      Object.keys(use.entrances ?? {}).flatMap(place => {
        const spot = placeSpot(use, place)
        return spot ? [{ place, spot, world: `${world.name} › ${use.instance.name}` }] : []
      })
    )
  )
}

/** The map (without its chunks, to be read a chunk at a time) that has a door into this place; null when none does. */
export function mapWithPlace(world: string, key: string): WorldMapOutline | null {
  const { outlines, errors } = worlds.mapOutlines(world)
  if (errors.length) throw new WorldError(`Maps of ${world} could not be read: ${errors.join('; ')}`)
  return outlines.find((o) => o.use.entrances?.[key]) ?? null
}

export function removeMap(id: string): boolean {
  return maps.remove(id)
}

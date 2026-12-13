import { placeSpot } from '@shared/maps'
import type { MapData, WorldMapUse } from '@shared/maps'
import { worlds } from '../worlds/store'
import { maps } from './store'

export function mapSpawns(id: string) {
  return worlds.usingMap(id).flatMap(world => {
    const use = worlds.mapUses(world.id).find(u => u.map === id)
    if (!use) return []
    return Object.keys(use.entrances ?? {}).flatMap(place => {
      const at = placeSpot(use, place)
      return at ? [{ place, at, world: world.name }] : []
    })
  })
}

export function mapWithPlace(world: string, key: string): { map: MapData; use: WorldMapUse } | null {
  for (const use of worlds.mapUses(world)) {
    const map = use.entrances?.[key] ? use.instance : null
    if (map) return { map, use }
  }
  return null
}

export function removeMap(id: string): boolean {
  return maps.remove(id)
}

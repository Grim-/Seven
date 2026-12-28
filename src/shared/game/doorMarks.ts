import { mapObjects, objectCenter, type WorldMapUse } from '../maps'
import { mapLayerHolding } from '../mapLayers/completeMap'
import type { MapMark } from '../mapLayers/trim'

/**
 * Every spot a world's doors use on one map layer: where each is entered and come back out to on the map it stands on,
 * and where it arrives on the one it leads to. `nameOf` names a place.
 */
export function doorMarks(uses: readonly WorldMapUse[], map: string, layer: string, nameOf: (place: string) => string): MapMark[] {
  return uses.flatMap((use) => {
    const { layers } = use.instance
    const objects = new Map(mapObjects(layers).map((o) => [o.id, o]))
    return Object.entries(use.entrances ?? {}).flatMap(([place, entry]) => {
      const object = use.map === map ? objects.get(entry.object) : undefined
      const center = object && mapLayerHolding(layers, object.id)?.id === layer ? objectCenter(object, layers) : null
      return entry.doors.flatMap((door): MapMark[] => {
        const name = `${nameOf(place)} · ${door.label}`
        const outside = center ? [door.approach, door.returnOffset].map((by) => ({ name, at: { x: center.x + by.x, y: center.y + by.y } })) : []
        return door.destination === map && door.destinationLayer === layer ? [...outside, { name, at: door.arrival }] : outside
      })
    })
  })
}

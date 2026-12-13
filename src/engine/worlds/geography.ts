import { exteriorPlace, parentOf, readGeography, requireId } from '@shared/game/geography'
import { mapObjects, type WorldMapUse } from '@shared/maps'

export function validateMapGeography(
  use: WorldMapUse,
  places: Record<string, Record<string, unknown>>,
  regions: Record<string, unknown>
): void {
  const map = use.instance
  if (!map || map.id !== use.map) throw new Error('Missing world map ' + use.map)
  const { cellRegions, entrances } = readGeography(use)
  const ids = new Set(map.subdivision?.cells.map(cell => cell.id))
  for (const [cell, region] of Object.entries(cellRegions)) {
    if (!ids.has(cell)) throw new Error('Unknown cell ' + cell + ' on ' + map.id)
    if (!Object.hasOwn(regions, region)) throw new Error('Unknown Region ' + region + ' on ' + map.id)
  }
  const objects = new Set(mapObjects(map.layers).map(o => o.id))
  const bindings = new Set<string>()
  for (const [place, entry] of Object.entries(entrances)) {
    exteriorPlace(places, place)
    if (!objects.has(entry.object)) throw new Error('Missing entrance object ' + entry.object + ' for ' + place)
    const binding = entry.object
    if (bindings.has(binding)) throw new Error('Entrance object already bound on ' + map.id + ': ' + entry.object)
    bindings.add(binding)
  }
}

export function validateGeography(
  uses: WorldMapUse[],
  places: Record<string, Record<string, unknown>>,
  regions: Record<string, unknown>,
  neighbours: { map: string; entrances: ReturnType<typeof readGeography>['entrances'] }[] = []
): void {
  const destinations = new Map<string, Set<string>>()
  const attached = new Set<string>()
  const links = [...uses, ...neighbours]
  for (const use of links) {
    requireId(use.map, 'World map')
    if (attached.has(use.map)) throw new Error('Duplicate world map ' + use.map)
    attached.add(use.map)
    for (const [place, entry] of Object.entries(use.entrances ?? {})) {
      if (destinations.has(place)) throw new Error('Duplicate entrance for ' + place)
      destinations.set(place, new Set(entry.doors.map(door => door.destination)))
    }
  }
  for (const use of uses) {
    validateMapGeography(use, places, regions)
    for (const [place, entry] of Object.entries(use.entrances ?? {})) {
      for (const door of entry.doors) {
        if (!attached.has(door.destination)) throw new Error('Missing destination ' + door.destination + ' for ' + place)
      }
    }
  }
  for (const use of links) {
    for (const key of Object.keys(use.entrances ?? {})) {
      const parent = parentOf(places, key)
      if (parent && !destinations.get(parent)?.has(use.map)) throw new Error(key + ' must be placed on the interior map of ' + parent)
    }
  }
}

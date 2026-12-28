import { useMemo } from 'react'
import type { PlaceVisitor } from '@shared/maps'
import { PLACE_TYPE_KEY, REGION_TYPE_KEY, type WorldChanges, type WorldEntity } from '@shared/world'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { usePresenceData } from './usePresence'
import { noteFailure } from '../../store/problems'

export type WorldLayer = 'template' | 'play'

const records = (world: string, type: string, layer: WorldLayer = 'play') =>
  engine('worlds.records', { id: world, type, layer }).catch(noteFailure('maps', `Could not load ${type}s`, () => ({})))
const changes = (world: string, layer: WorldLayer = 'play') =>
  engine('worlds.changes', { id: world, type: PLACE_TYPE_KEY, layer }).catch(noteFailure('maps', 'Could not load the place changes', () => ({})))

const withRegionsOf = (places: Record<string, WorldEntity>, owners: Record<string, string | null>): Record<string, WorldEntity> =>
  Object.fromEntries(Object.entries(places).map(([key, place]) => [key, { ...place, Region: owners[key] ?? null }]))

/** These places, each with the Region its outermost entrance stands in (worked out by the engine, which reads only the chunks under the entrances). */
export function usePlacesWithRegions(world: string, places: Record<string, WorldEntity>, layer: WorldLayer = 'play', withRegions = true): Record<string, WorldEntity> {
  const owners = useLive(
    () => (withRegions ? engine('worlds.placeRegions', { id: world, layer }) : Promise.resolve(null)),
    'worlds.changed',
    [world, layer, withRegions]
  )
  return useMemo(() => (owners ? withRegionsOf(places, owners) : places), [places, owners])
}

/** A world's places; with `withRegions`, each with the Region its outermost entrance stands in. */
export function usePlaceRecords(world: string, withRegions = false, layer: WorldLayer = 'play'): Record<string, WorldEntity> {
  const places: Record<string, WorldEntity> = useLive(() => records(world, PLACE_TYPE_KEY, layer), 'worlds.changed', [world, layer]) ?? {}
  return usePlacesWithRegions(world, places, layer, withRegions)
}

const NO_REGIONS: Record<string, string | null> = {}

/** The Region each actor standing on the world's maps is in, by actor (worked out by the engine from the chunk under each). */
export function useStandingRegions(world: string): Record<string, string | null> {
  return useLive(
    () => engine('worlds.standingRegions', { id: world }),
    ['worlds.changed', 'saves.changed'],
    [world]
  ) ?? NO_REGIONS
}

export function useRegionRecords(world: string, layer: WorldLayer = 'play'): Record<string, WorldEntity> {
  return useLive(() => records(world, REGION_TYPE_KEY, layer), 'worlds.changed', [world, layer]) ?? {}
}

export interface PlaceData {
  places: Record<string, WorldEntity>
  changes: Record<string, WorldChanges>
  here: Record<string, PlaceVisitor[]>
}

export function usePlaceData(world: string, layer: WorldLayer = 'play'): PlaceData | null {
  const places = useLive(() => records(world, PLACE_TYPE_KEY, layer), 'worlds.changed', [world, layer])
  const changed = useLive(() => changes(world, layer), 'worlds.changed', [world, layer])
  const here = usePresenceData(world)
  return places && changed && here ? { places, changes: changed, here } : null
}

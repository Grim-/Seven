import { useMemo } from 'react'
import { placeRegions } from '@shared/game/zones'
import type { WorldMapUse, PlaceVisitor } from '@shared/maps'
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

export function withPlaceRegions(places: Record<string, WorldEntity>, uses: WorldMapUse[]): Record<string, WorldEntity> {
  const owners = placeRegions(places, uses)
  return Object.fromEntries(Object.entries(places).map(([key, place]) => [key, { ...place, Region: owners[key] }]))
}

export function usePlaceRecords(world: string, uses?: WorldMapUse[], layer: WorldLayer = 'play'): Record<string, WorldEntity> {
  const places = useLive(() => records(world, PLACE_TYPE_KEY, layer), 'worlds.changed', [world, layer]) ?? {}
  return useMemo(() => uses ? withPlaceRegions(places, uses) : places, [places, uses])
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

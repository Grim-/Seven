import { useMemo, useSyncExternalStore } from 'react'
import { listTerrainTypes, terrainTypeRegistry, type TerrainTypeDef } from '@shared/game/terrainTypes'
import type { BrowseOption } from '../ui'

const subscribe = (listener: () => void) => terrainTypeRegistry.subscribe(listener)

/** Registered terrain type definitions, live-updated if a Module adds or removes one. */
export function useTerrainTypeDefs(): readonly TerrainTypeDef[] {
  return useSyncExternalStore(subscribe, listTerrainTypes)
}

/** Every terrain type as a choice, grouped as cells keep them apart. */
export function useTerrainTypes(): BrowseOption[] {
  const defs = useTerrainTypeDefs()
  return useMemo(
    () => defs.map((t) => ({ value: t.id, label: t.label, group: t.group, note: t.description })),
    [defs]
  )
}

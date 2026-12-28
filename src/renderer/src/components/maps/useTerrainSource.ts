import { useMemo } from 'react'
import { terrainTypeOf } from '@shared/game/terrainTypes'
import type { TerrainSource } from '@shared/game/mapTerrain'
import { useData } from '../../store/data'
import { useTerrainTypeDefs } from '../game/useTerrainTypes'

/**
 * Tiles' terrain types for making cells: each tileset picture's data (read when asked, so a picture just added
 * counts) and the registered terrain type definitions.
 */
export function useTerrainSource(): TerrainSource {
  const defs = useTerrainTypeDefs()
  return useMemo(
    () => ({ atlas: (id: string) => useData.getState().assetById.get(id)?.atlas, terrainType: terrainTypeOf }),
    [defs]
  )
}

/** The terrain source, or an error saying why cells can't be made yet. */
export function requireTerrain(source: TerrainSource | null): TerrainSource {
  if (!source) throw new Error('Terrain definitions are not ready yet; try again in a moment.')
  return source
}

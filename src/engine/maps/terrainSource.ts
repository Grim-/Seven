import { terrainTypeOf } from '@shared/game/terrainTypes'
import type { TerrainSource } from '@shared/game/mapTerrain'
import { data } from '../data/hub'

/** Tiles' terrain types as Seven has them now: each tileset picture's data and the terrain type definitions. */
export function terrainSource(): TerrainSource {
  const atlases = new Map(data.assets.list().map((a) => [a.id, a.atlas]))
  return { atlas: (id) => atlases.get(id), terrainType: terrainTypeOf }
}

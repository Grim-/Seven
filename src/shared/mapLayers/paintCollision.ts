import type { MapLayerData } from '../maps'
import { areaHolding } from './area'
import { chunkKeysNear, tileOf } from './chunk'
import type { TileArea } from './collision'
import { grownLayer } from './completeMap'
import { COLLISION_GRID, mapLayerType } from './index'

/** The area a map layer has once collision `type` is painted at `tiles` (`tileNumber`): grown to hold them; erasing ('') never grows it. */
const paintedArea = (layer: MapLayerData, tiles: readonly number[], type: string): TileArea => (type ? areaHolding(layer.area, tiles) : layer.area)

/** The chunks painting collision at `tiles` changes, which must be loaded first. */
export const collisionPaintKeys = (layer: MapLayerData, tiles: readonly number[], type: string): string[] => chunkKeysNear(paintedArea(layer, tiles, type), tiles, 0)

/**
 * A map layer with collision `type` painted at `tiles` (`tileNumber`; '' erases), grown to hold what is painted past
 * its edge. Only the chunks they are in change (`collisionPaintKeys`); `holds` says whether a chunk is loaded. The same
 * layer when nothing changed.
 */
export function withCollisionPainted(layer: MapLayerData, tiles: readonly number[], type: string, holds: (key: string) => boolean): MapLayerData {
  const now = grownLayer(layer, paintedArea(layer, tiles, type))
  const stored = mapLayerType(now).stored
  if (!stored) return layer
  const types = type && !now.collision.types.includes(type) ? [...now.collision.types, type] : now.collision.types
  const value = type ? types.indexOf(type) + 1 : 0
  const record = now as unknown as Record<string, unknown>
  const grid = stored.grids(record, holds)[COLLISION_GRID]
  const edited = grid.edit(collisionPaintKeys(layer, tiles, type), (cells) => {
    for (const tile of tiles) cells.set(...tileOf(tile), value)
  })
  if (edited === grid && types === now.collision.types) return layer
  return stored.withGrids({ ...record, collision: { ...now.collision, types } }, { [COLLISION_GRID]: edited }) as unknown as MapLayerData
}

import { terrainLayers, type ChunkRead, type TerrainSource } from '@shared/game/mapTerrain'
import { bakeInBatches } from '@shared/mapBake'
import { collisionLayersIn } from '@shared/mapLayers/collision'
import { mapSpace } from '@shared/mapLayers/completeMap'
import type { MapEdit } from '@shared/mapLayers'
import type { WorkHandle } from '@shared/work'
import type { ChunkedMapRead } from './chunkFiles'
import { bakeOutline, storedBakeHost } from './bakeHost'

/** Reads some chunks of a stored map, one by one, as a `ChunkRead` asks for them. */
export function chunkReadOf(read: ChunkedMapRead): ChunkRead {
  return {
    keys: (layer) => read.layers[layer]?.chunks ?? [],
    read: (want) =>
      Object.fromEntries(
        Object.entries(want).map(([layer, keys]) => {
          const kept = new Set(read.layers[layer]?.chunks ?? [])
          return [layer, Object.fromEntries(keys.filter((key) => kept.has(key)).map((key) => [key, read.part(layer, key)]))]
        })
      )
  }
}

/**
 * Gives every complete map of a stored map new cells made from its tiles through the bake runner (`bakeInBatches`),
 * `batch` chunks at a time, each batch saved with `save` as it is made: neither the tiles nor the complete maps are
 * ever read whole. Steps `work` by chunks. Throws when the map has no terrain to make cells from.
 */
export async function makeCellsInBatches(read: ChunkedMapRead, source: TerrainSource, save: (edit: MapEdit) => void, batch: number, work: WorkHandle): Promise<void> {
  const grounds = collisionLayersIn(read.outline.layers).flatMap((layer) => terrainLayers(mapSpace(read.outline, layer.id)))
  if (!grounds.some((ground) => read.layers[ground.id]?.chunks.length)) throw new Error('Cells cannot be made for this map: it has no terrain to make them from.')
  const state = { input: null, terrain: source, map: bakeOutline(read), layerId: null, only: null, fresh: false }
  await bakeInBatches(state, ['tiles'], storedBakeHost(read, save), batch, work)
}

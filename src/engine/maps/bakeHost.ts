import { withCellHeaders, type BakeHost } from '@shared/mapBake'
import type { MapData } from '@shared/maps'
import type { MapEdit } from '@shared/mapLayers'
import type { ChunkedMapRead } from './chunkFiles'

/** A stored map's outline with each complete map's cells (without their chunks) put back in it: what a bake starts from. */
export function bakeOutline(read: ChunkedMapRead): MapData {
  const cells: Record<string, unknown> = {}
  for (const [id, info] of Object.entries(read.layers)) if (info.cells !== undefined) cells[id] = info.cells
  return withCellHeaders(read.outline, cells)
}

/** A bake host over a stored map read a chunk at a time: only the chunks asked for are read, and each batch is saved with `save`. */
export function storedBakeHost(read: ChunkedMapRead, save: (edit: MapEdit) => void): BakeHost {
  const keeps = new Map<string, ReadonlySet<string>>()
  const kept = (layer: string) => read.layers[layer]?.chunks ?? []
  const has = (layer: string) => keeps.get(layer) ?? keeps.set(layer, new Set(kept(layer))).get(layer)!
  return {
    read: (layer, keys) => Object.fromEntries(keys.filter((key) => has(layer).has(key)).map((key) => [key, read.part(layer, key)])),
    kept,
    save
  }
}

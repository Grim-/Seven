import type { MapData } from '../../src/shared/maps'
import type { MapEdit } from '../../src/shared/mapLayers'
import type { ChunkedMapRead, ChunkParts } from '../../src/engine/maps/chunkFiles'
import './viteGlob'

const { findMapLayerType } = await import('../../src/shared/mapLayers')
const { withLayersWhole } = await import('../../src/engine/maps/chunkFiles')

type Node = Record<string, unknown>
const isNode = (v: unknown): v is Node => Boolean(v) && typeof v === 'object' && !Array.isArray(v)

/** Every stored layer of a map read a chunk at a time. */
const allLayers = (read: ChunkedMapRead) => new Set(Object.keys(read.layers))

/** A stored map joined whole, every chunk of it read, to check what was saved. */
export function wholeOf(read: ChunkedMapRead): MapData {
  return withLayersWhole(read, allLayers(read))
}

/**
 * The edit saving `next` (a map `wholeOf(read)` gave, changed) over every layer of the stored map: each layer written
 * whole, losing the chunks it no longer has. For tests that build a stored map from a whole one.
 */
export function wholeEdit(read: ChunkedMapRead, next: MapData): MapEdit {
  const parts: ChunkParts = {}
  const walk = (layers: unknown): void => {
    if (!Array.isArray(layers)) return
    for (const l of layers) {
      if (!isNode(l)) continue
      const info = read.layers[String(l.id)]
      const stored = findMapLayerType(String(l.kind))?.stored
      if (stored && info) {
        const { chunks } = stored.split(l)
        parts[String(l.id)] = Object.fromEntries(info.chunks.filter((key) => !(key in chunks)).map((key) => [key, null]))
      }
      walk(l.layers)
    }
  }
  walk(next.layers)
  return { map: next, cells: {}, parts }
}

import type { TileChunks, TileLayerData } from '../../maps'
import { streamedObject } from '../../jsonStream'
import { registerMapLayerType } from '../registry'
import { tileGridChunks } from '../storedChunks'
import { checkTileChunk, trimmedChunks } from '../tileGrid'

/** A layer's tile chunks as sent or kept, each checked to be one (a chunk that isn't is refused, never mended); chunks with no tiles are left out. */
function cleanChunks(v: unknown): TileChunks {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return {}
  const out: Record<string, readonly number[]> = {}
  for (const [key, part] of Object.entries(v)) {
    const tiles = cleanTileChunk(key, part)
    if (tiles) out[key] = tiles
  }
  return out
}

/** One chunk of a layer's tiles, checked; undefined when it has no tiles. */
function cleanTileChunk(key: string, part: unknown): readonly number[] | undefined {
  checkTileChunk(key, part)
  return part.some((t) => t !== 0) ? part : undefined
}

registerMapLayerType<TileLayerData>({
  kind: 'tiles',
  ground: true,
  stored: tileGridChunks,
  streamedJoin: {
    standIn: () => null,
    fields: [{ path: ['chunks'], streamed: (_kept, _cleaned, keys, part) => streamedObject(keys, (key) => cleanTileChunk(key, part(key))) }]
  },
  clean: (v, base) => ({ ...base, kind: 'tiles', chunks: cleanChunks(v.chunks) }),
  bounds: () => null,
  pictures: () => [],
  trimmed: (layer, keep) => ({ ...layer, chunks: trimmedChunks(layer.chunks, keep) })
})

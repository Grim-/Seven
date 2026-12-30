import { changeLayer, childLayers, spaceArea, withChildren, type MapLayer, type MapLayerData, type MapSpace } from '../maps'
import { areaAround } from './area'
import { COLLISION_CHUNK, chunkIn, chunkKey, chunkKeysOver, keysSpan, readChunkKey } from './chunk'
import type { TileArea } from './collision'
import { completeMapOf, growTo } from './completeMap'
import { completeMapChunks } from './storedChunks'

export interface ChunkSlotCoord {
  cx: number
  cy: number
  key: string
}

export interface StampChunkPlan {
  /** Every 128×128 chunk covered by the stamp footprint. */
  footprintChunks: string[]
  /** Chunks already present on the map. */
  existingHits: string[]
  /** New chunks that stamping here will create. */
  addedChunks: string[]
  /** True when existing + added chunks remain a single 4-connected contiguous region. */
  contiguous: boolean
}

const CARDINAL: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1]
]

/**
 * Checks whether a non-empty set of chunk keys forms one 4-connected contiguous component.
 */
export function areChunksContiguous(keys: ReadonlySet<string>): boolean {
  if (keys.size <= 1) return true
  const first = keys.values().next().value
  if (!first) return true
  const visited = new Set<string>([first])
  const queue: string[] = [first]
  while (queue.length > 0) {
    const cur = queue.shift()!
    const parsed = readChunkKey(cur)
    if (!parsed) continue
    const [cx, cy] = parsed
    for (const [dx, dy] of CARDINAL) {
      const next = chunkKey(cx + dx, cy + dy)
      if (keys.has(next) && !visited.has(next)) {
        visited.add(next)
        queue.push(next)
      }
    }
  }
  return visited.size === keys.size
}

/**
 * The active 128×128 chunks of a map space: stored data chunks + any open workspace chunks,
 * falling back to the chunks spanned by `fallbackArea` when a brand-new map has no stored chunks yet.
 */
export function activeChunkKeys(
  storedKeys: Iterable<string>,
  openKeys: Iterable<string> = [],
  fallbackArea?: TileArea | null
): string[] {
  const out = new Set<string>()
  for (const k of storedKeys) if (readChunkKey(k)) out.add(k)
  for (const k of openKeys) if (readChunkKey(k)) out.add(k)
  if (out.size === 0 && fallbackArea) {
    for (const k of chunkKeysOver(fallbackArea)) out.add(k)
  }
  return [...out]
}

/**
 * Every 4-connected empty chunk slot bordering `existing`, sorted top-to-bottom then left-to-right.
 * Mirrors the `openNeighbors` edge `+` slots of Chat Tabletop's SurfaceTop Overview.
 */
export function contiguousChunkNeighbors(existing: Iterable<string>): ChunkSlotCoord[] {
  const present = new Set<string>()
  for (const k of existing) if (readChunkKey(k)) present.add(k)
  if (present.size === 0) return [{ cx: 0, cy: 0, key: chunkKey(0, 0) }]
  const out = new Map<string, ChunkSlotCoord>()
  for (const k of present) {
    const parsed = readChunkKey(k)
    if (!parsed) continue
    const [cx, cy] = parsed
    for (const [dx, dy] of CARDINAL) {
      const nx = cx + dx
      const ny = cy + dy
      const nk = chunkKey(nx, ny)
      if (!present.has(nk) && !out.has(nk)) out.set(nk, { cx: nx, cy: ny, key: nk })
    }
  }
  return [...out.values()].sort((a, b) => (a.cy !== b.cy ? a.cy - b.cy : a.cx - b.cx))
}

/**
 * Whether chunk `key` can be deleted while keeping at least 1 chunk and preserving 4-connected contiguity.
 */
export function canDeleteChunk(existing: Iterable<string>, key: string): boolean {
  const present = new Set<string>()
  for (const k of existing) if (readChunkKey(k)) present.add(k)
  if (!present.has(key) || present.size <= 1) return false
  present.delete(key)
  return areChunksContiguous(present)
}

/**
 * Evaluates stamping `stampArea` (in tiles) against `existing` chunks:
 * lists which chunks already exist, which new chunks will be added, and whether the result stays contiguous.
 */
export function stampChunkPlan(existing: Iterable<string>, stampArea: TileArea): StampChunkPlan {
  const present = new Set<string>()
  for (const k of existing) if (readChunkKey(k)) present.add(k)
  const footprintChunks = chunkKeysOver(stampArea)
  const existingHits: string[] = []
  const addedChunks: string[] = []
  const combined = new Set<string>(present)
  for (const k of footprintChunks) {
    if (present.has(k)) existingHits.push(k)
    else {
      addedChunks.push(k)
      combined.add(k)
    }
  }
  const contiguous = addedChunks.length === 0 || present.size === 0 || areChunksContiguous(combined)
  return { footprintChunks, existingHits, addedChunks, contiguous }
}

/** Grows `space` to cover chunk `(cx, cy)`. */
export function withChunkAdded(space: MapSpace, cx: number, cy: number): MapSpace {
  const tileArea: TileArea = {
    column: cx * COLLISION_CHUNK,
    row: cy * COLLISION_CHUNK,
    columns: COLLISION_CHUNK,
    rows: COLLISION_CHUNK
  }
  return growTo(space, tileArea)
}

function dropChunksFromLayers(layers: MapLayer[], keys: ReadonlySet<string>): MapLayer[] {
  return layers.map((layer) => {
    if (layer.kind === 'tiles') {
      let changed = false
      const next = { ...layer.chunks }
      for (const k of keys) {
        if (k in next) {
          delete next[k]
          changed = true
        }
      }
      return changed ? { ...layer, chunks: next } : layer
    }
    const kids = childLayers(layer)
    if (kids) return withChildren(layer, dropChunksFromLayers(kids, keys))
    return layer
  })
}

/**
 * Deletes every stored part of `keys` (tiles, painted collision, Voronoi cells, and generated `made` data)
 * across `space` so `HeldMap` writes `null` for each chunk and `writeChunkParts` deletes their files from disk.
 * Tightens `space`'s bounding area to `remainingChunkKeys` so empty outer space disappears too.
 */
export function withChunksDeleted(space: MapSpace, keys: readonly string[], remainingChunkKeys?: readonly string[]): MapSpace {
  const valid = keys.filter((k) => chunkIn(k) !== null)
  if (!valid.length) return space
  const dropSet = new Set(valid)
  const own = completeMapOf(space, space.space)
  const strippedOwn = completeMapChunks.join(own as unknown as Record<string, unknown>, {}, valid) as unknown as MapLayerData
  const nextLayers = dropChunksFromLayers(strippedOwn.layers, dropSet)
  const nextSpan = remainingChunkKeys?.length ? keysSpan(remainingChunkKeys) : null
  const nextArea = nextSpan ?? spaceArea(space)
  const updated: MapLayerData = {
    ...strippedOwn,
    area: nextArea,
    layers: nextLayers
  }
  return {
    ...space,
    layers: changeLayer(space.layers, own.id, () => updated)
  }
}

/** Removes one chunk completely from `space` (tiles, collision, cells, made). */
export function withChunkCleared(space: MapSpace, key: string, remainingChunkKeys?: readonly string[]): MapSpace {
  return withChunksDeleted(space, [key], remainingChunkKeys)
}

/** Pixel bounds of a chunk key in map coordinates; null for invalid keys. */
export function chunkBoundsPx(key: string, tile: { w: number; h: number }): { x: number; y: number; w: number; h: number } | null {
  const c = chunkIn(key)
  if (!c) return null
  return { x: c.column * tile.w, y: c.row * tile.h, w: c.columns * tile.w, h: c.rows * tile.h }
}

/** Area covering all existing chunks plus a new chunk coordinate. */
export function areaWithChunk(area: TileArea, cx: number, cy: number): TileArea {
  return areaAround(area, {
    column: cx * COLLISION_CHUNK,
    row: cy * COLLISION_CHUNK,
    columns: COLLISION_CHUNK,
    rows: COLLISION_CHUNK
  })
}

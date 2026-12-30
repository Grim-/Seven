import type { Bounds } from '../shapes'
import { COLLISION_CHUNK, readChunkKey } from './chunk'
import type { SpaceArea } from './heldMap'

/** Unified map residency and bitmap cache budgets derived from the user's `chunkRing` setting. */
export interface MapResidencyBudget {
  /** Maximum populated chunks kept resident in `HeldMap` per view (active viewport + closest warmed rings). */
  maxResidentChunks: number
  /** Maximum off-screen `ChunkPictures` bitmaps kept across all layers of one map canvas. */
  maxOffscreenPictures: number
  /** Maximum memory (bytes) those off-screen bitmaps take together, whatever their size. */
  maxOffscreenPictureBytes: number
  /** Maximum memory (bytes) of the full-size `32×32` squares kept once out of view, across all tile layers of one map canvas. */
  maxPieceBytes: number
}

/** Memory allowed for each off-screen picture counted: half of one 1024 pixels a side (4 MB), so the default setting keeps 128 MB. */
const BYTES_A_PICTURE = 2 * 1024 * 1024

/** Memory allowed for each full-size square counted: one of 32-pixel tiles, so the default setting keeps 192 MB: 48 of those, or 192 of 16-pixel tiles. */
const BYTES_A_PIECE = 4 * 1024 * 1024

/**
 * Derives bounded, map-wide streaming and bitmap cache limits from the user's `chunkRing` setting (`0..8`, default `1`).
 * Keeps a 54-chunk world fully warmable in the background at the default setting while bounding mega-maps cleanly.
 */
export function mapResidencyBudget(chunkRing: number): MapResidencyBudget {
  const ring = Math.max(0, Math.min(8, Math.floor(Number.isFinite(chunkRing) ? chunkRing : 1)))
  const pictures = ring === 0 ? 16 : Math.min(256, 32 + ring * 32)
  return {
    maxResidentChunks: pictures,
    maxOffscreenPictures: pictures,
    maxOffscreenPictureBytes: pictures * BYTES_A_PICTURE,
    maxPieceBytes: Math.min(160, 24 + ring * 24) * BYTES_A_PIECE
  }
}

/** Chunk-grid center `(col, row)` of a pixel viewport `Bounds` (fractional for smooth distance tie-breaking). */
export function viewportChunkCenter(area: Bounds, tile: { w: number; h: number }): { col: number; row: number } {
  const tw = Math.max(1, tile.w)
  const th = Math.max(1, tile.h)
  const centerTileCol = (area.x + area.w / 2) / tw
  const centerTileRow = (area.y + area.h / 2) / th
  return { col: centerTileCol / COLLISION_CHUNK, row: centerTileRow / COLLISION_CHUNK }
}

/** Chebyshev ring distance from chunk `(col, row)` to `(centerCol, centerRow)`. */
export const chunkRingDistance = (col: number, row: number, centerCol: number, centerRow: number): number =>
  Math.max(Math.abs(col + 0.5 - centerCol), Math.abs(row + 0.5 - centerRow))

/** Squared Euclidean distance from chunk `(col, row)` center to `(centerCol, centerRow)`. */
export const chunkDistanceSq = (col: number, row: number, centerCol: number, centerRow: number): number => {
  const dx = col + 0.5 - centerCol
  const dy = row + 0.5 - centerRow
  return dx * dx + dy * dy
}

/**
 * Ranks chunk keys outward in expanding distance rings around `(centerCol, centerRow)` (nearest ring first, Euclidean
 * tie-break within each ring, key string tie-break for determinism), skipping any key in `exclude` and capping to `limit`.
 */
export function orderChunksByDistance(
  keys: Iterable<string>,
  centerCol: number,
  centerRow: number,
  exclude?: ReadonlySet<string>,
  limit?: number
): string[] {
  const scored: { key: string; ring: number; distSq: number }[] = []
  for (const key of keys) {
    if (exclude?.has(key)) continue
    const at = readChunkKey(key)
    if (!at) continue
    scored.push({
      key,
      ring: chunkRingDistance(at[0], at[1], centerCol, centerRow),
      distSq: chunkDistanceSq(at[0], at[1], centerCol, centerRow)
    })
  }
  scored.sort((a, b) => Math.floor(a.ring) - Math.floor(b.ring) || a.distSq - b.distSq || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const out = limit !== undefined && limit >= 0 ? scored.slice(0, limit) : scored
  return out.map((entry) => entry.key)
}

/** Stable deduplication key for a `SpaceArea`. */
export const spaceAreaKey = (area: SpaceArea): string => `${area.space}|${area.column},${area.row},${area.columns},${area.rows}`

/**
 * Ranks `SpaceArea` chunks (which may be offset by `layer.offset` / `placedAt`) outward in distance rings around the
 * viewport center in tile coordinates `(centerTileCol, centerTileRow)`.
 */
export function orderAreasByDistance(
  areas: readonly SpaceArea[],
  centerTileCol: number,
  centerTileRow: number,
  exclude?: ReadonlySet<string>,
  limit?: number
): SpaceArea[] {
  const centerCol = centerTileCol / COLLISION_CHUNK
  const centerRow = centerTileRow / COLLISION_CHUNK
  const scored: { area: SpaceArea; key: string; ring: number; distSq: number }[] = []
  const seen = new Set<string>()
  for (const area of areas) {
    const key = spaceAreaKey(area)
    if (seen.has(key) || exclude?.has(key)) continue
    seen.add(key)
    const cx = (area.column + area.columns / 2) / COLLISION_CHUNK - 0.5
    const cy = (area.row + area.rows / 2) / COLLISION_CHUNK - 0.5
    scored.push({
      area,
      key,
      ring: chunkRingDistance(cx, cy, centerCol, centerRow),
      distSq: chunkDistanceSq(cx, cy, centerCol, centerRow)
    })
  }
  scored.sort((a, b) => Math.floor(a.ring) - Math.floor(b.ring) || a.distSq - b.distSq || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0))
  const out = limit !== undefined && limit >= 0 ? scored.slice(0, limit) : scored
  return out.map((entry) => entry.area)
}

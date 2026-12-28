import { COLLISION_CHUNK } from './chunk'

/** Tiles are drawn one by one while a tile covers at least this many screen pixels; further out each chunk is drawn as one picture. */
export const FULL_TILE_PIXELS = 6

/** The smallest picture a chunk is drawn as, in pixels a side. */
const SMALLEST_PICTURE = 4

/**
 * How a chunk of tiles is drawn at a zoom (screen pixels per map pixel): null while its tiles are drawn one by one, or
 * the size (pixels a side) of the picture it is drawn as, the power of two at or above its size on screen. Pictures
 * of a chunk at sizes in between are never made, so zooming redraws a chunk only when its size on screen doubles or halves.
 */
export function chunkPictureSize(zoom: number, tile: { w: number; h: number }): number | null {
  const tilePixels = Math.min(tile.w, tile.h) * zoom
  if (tilePixels >= FULL_TILE_PIXELS) return null
  const onScreen = Math.max(1, Math.max(tile.w, tile.h) * COLLISION_CHUNK * zoom)
  return Math.max(SMALLEST_PICTURE, 2 ** Math.ceil(Math.log2(onScreen)))
}

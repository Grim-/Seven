import { COLLISION_CHUNK } from './chunk'

/** Tiles are drawn one by one while a tile covers at least this many screen pixels; further out each chunk is drawn as one picture. */
export const FULL_TILE_PIXELS = 6

/** The smallest picture a chunk is drawn as, in pixels a side. */
const SMALLEST_PICTURE = 4

/**
 * How a chunk of tiles is drawn at a zoom (screen pixels per map pixel): null while its tiles are drawn one by one, or
 * the size (pixels a side) it is shown at from its picture (`fullPictureSize`), the power of two at or above its size on
 * screen, so what is shown changes only when its size on screen doubles or halves.
 */
export function chunkPictureSize(zoom: number, tile: { w: number; h: number }): number | null {
  const tilePixels = Math.min(tile.w, tile.h) * zoom
  if (tilePixels >= FULL_TILE_PIXELS) return null
  return sizeAt(zoom, tile)
}

/** The power of two at or above a chunk's size on screen. */
function sizeAt(zoom: number, tile: { w: number; h: number }): number {
  const onScreen = Math.max(1, Math.max(tile.w, tile.h) * COLLISION_CHUNK * zoom)
  return Math.max(SMALLEST_PICTURE, 2 ** Math.ceil(Math.log2(onScreen)))
}

/** The biggest picture (pixels a side) any zoom asks of a chunk: made at this size once, its picture is good for every zoom. */
export const fullPictureSize = (tile: { w: number; h: number }): number => sizeAt(FULL_TILE_PIXELS / Math.max(1, Math.min(tile.w, tile.h)), tile)

/** A chunk's picture as it is made: its size (`fullPictureSize`), its pixels per map pixel, and how many pixels it is across and down. */
export function chunkPictureBox(chunk: { columns: number; rows: number }, tile: { w: number; h: number }) {
  const size = fullPictureSize(tile)
  const scale = size / (COLLISION_CHUNK * Math.max(tile.w, tile.h, 1))
  return { size, scale, width: Math.max(1, Math.ceil(chunk.columns * tile.w * scale)), height: Math.max(1, Math.ceil(chunk.rows * tile.h * scale)) }
}

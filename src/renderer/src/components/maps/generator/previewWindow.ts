import { TILE_READ_REACH } from 'agent_map_gen'
import type { GridArea } from '@shared/graphTypes'
import { COLLISION_CHUNK } from '@shared/mapLayers/chunk'

/** The preview's camera: the map's frame moved by (x, y) from the middle of the viewport, then scaled by `zoom`. */
export interface PreviewCamera {
  x: number
  y: number
  zoom: number
}

/** Rounds an area out to whole chunks, kept to a map `width` × `height`, so a small pan keeps the same window. */
function toChunks(column0: number, row0: number, column1: number, row1: number, width: number, height: number): GridArea {
  const c0 = Math.max(0, Math.floor(column0 / COLLISION_CHUNK) * COLLISION_CHUNK)
  const r0 = Math.max(0, Math.floor(row0 / COLLISION_CHUNK) * COLLISION_CHUNK)
  const c1 = Math.min(width, Math.ceil(column1 / COLLISION_CHUNK) * COLLISION_CHUNK)
  const r1 = Math.min(height, Math.ceil(row1 / COLLISION_CHUNK) * COLLISION_CHUNK)
  return { column: c0, row: r0, columns: Math.max(1, c1 - c0), rows: Math.max(1, r1 - r0) }
}

/**
 * The part of a map `width` × `height` the preview shows: the cells inside the viewport, with enough around them to draw
 * the tiles at its edge, rounded out to whole chunks. A map frame `cellPx` pixels a cell sits in the middle of the
 * viewport, moved and scaled by the camera. Null while the viewport isn't on screen.
 */
export function previewWindow(viewport: { width: number; height: number }, cam: PreviewCamera, cellPx: number, width: number, height: number): GridArea | null {
  if (!viewport.width || !viewport.height || width < 1 || height < 1) return null
  const frameX = (screen: number) => (screen - viewport.width / 2 - cam.x) / cam.zoom + (width * cellPx) / 2
  const frameY = (screen: number) => (screen - viewport.height / 2 - cam.y) / cam.zoom + (height * cellPx) / 2
  const keep = (v: number, size: number) => Math.max(0, Math.min(size - 1, v))
  const column0 = keep(Math.floor(frameX(0) / cellPx), width) - TILE_READ_REACH
  const column1 = keep(Math.ceil(frameX(viewport.width) / cellPx), width) + TILE_READ_REACH + 1
  const row0 = keep(Math.floor(frameY(0) / cellPx), height) - TILE_READ_REACH
  const row1 = keep(Math.ceil(frameY(viewport.height) / cellPx), height) + TILE_READ_REACH + 1
  return toChunks(column0, row0, column1, row1, width, height)
}

/** A window `side` cells square in the middle of a map `width` × `height`, for before the preview is on screen. */
export function middleWindow(width: number, height: number, side: number): GridArea {
  const half = Math.floor(side / 2)
  return toChunks(Math.floor(width / 2) - half, Math.floor(height / 2) - half, Math.floor(width / 2) + half, Math.floor(height / 2) + half, width, height)
}

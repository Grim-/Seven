import { resolveMaterialTiles } from 'agent_map_gen'
import type { MapValue } from '@shared/graphTypes'
import type { Tileset } from '@shared/maps'
import type { BlendTable } from '@shared/tilesetBlend'

/**
 * Draws a Map's tiles as the real tiles they will become with the tileset picture's blend table, sliced from its image (the
 * same resolve the Map Editor runs on apply). Returns a summary line.
 */
/** The pixels a cell gets when a map `width` × `height` is drawn in tiles to fit 384. */
export const materialCellPx = (width: number, height: number): number => Math.max(2, Math.min(8, Math.floor(384 / Math.max(width, height))))

/** Upper bound for per-tile `ctx.drawImage` blitting in the live preview; larger maps keep the fast color-coded preview so the UI never freezes. */
const MAX_TILE_PREVIEW_CELLS = 256 * 256

export function drawMaterialTiles(
  canvas: HTMLCanvasElement,
  map: MapValue,
  tileset: Tileset,
  image: HTMLImageElement,
  table: BlendTable,
  terrainOf: Record<number, string>,
  blocking: readonly number[],
  goBetween: boolean,
  /** Pixels a cell; left out, as many as fit 384. */
  cellPx?: number
): string {
  const { width, height } = map
  if (width * height > MAX_TILE_PREVIEW_CELLS) {
    return `${new Set(map.tiles).size} tiles · ${width}×${height} (fast preview)`
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const px = cellPx ?? materialCellPx(width, height)
  canvas.width = width * px
  canvas.height = height * px
  ctx.imageSmoothingEnabled = false
  const { groundTiles } = resolveMaterialTiles(map, { terrainOf, blocking, firstGid: tileset.first, goBetween, wangData: table })
  const cols = Math.max(1, tileset.columns)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gid = groundTiles[y * width + x]
      if (!gid) continue
      const local = gid - tileset.first
      const sx = tileset.margin + (local % cols) * (tileset.tile.w + tileset.spacing)
      const sy = tileset.margin + Math.floor(local / cols) * (tileset.tile.h + tileset.spacing)
      ctx.drawImage(image, sx, sy, tileset.tile.w, tileset.tile.h, x * px, y * px, px, px)
    }
  }
  return `${new Set(map.tiles).size} tiles · ${width}×${height}`
}

import { resolveMaterialTiles } from 'agent_map_gen'
import type { MapValue } from '@shared/graphTypes'
import type { Tileset } from '@shared/maps'

/**
 * Draws a Map's tiles as the real Wang tiles they will become, sliced from the tileset image (the
 * same resolve the Map Editor runs on apply). Returns a summary line.
 */
export function drawMaterialTiles(
  canvas: HTMLCanvasElement,
  map: MapValue,
  tileset: Tileset,
  image: HTMLImageElement,
  terrainOf: Record<number, string>,
  blocking: readonly number[]
): string {
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const { width, height } = map
  const px = Math.max(2, Math.min(8, Math.floor(384 / Math.max(width, height))))
  canvas.width = width * px
  canvas.height = height * px
  ctx.imageSmoothingEnabled = false
  const { groundTiles } = resolveMaterialTiles(map, { terrainOf, blocking, firstGid: tileset.first })
  const cols = Math.max(1, tileset.columns)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const local = Math.max(0, groundTiles[y * width + x] - tileset.first)
      const sx = tileset.margin + (local % cols) * (tileset.tile.w + tileset.spacing)
      const sy = tileset.margin + Math.floor(local / cols) * (tileset.tile.h + tileset.spacing)
      ctx.drawImage(image, sx, sy, tileset.tile.w, tileset.tile.h, x * px, y * px, px, px)
    }
  }
  return `${new Set(map.tiles).size} tiles · ${width}×${height}`
}

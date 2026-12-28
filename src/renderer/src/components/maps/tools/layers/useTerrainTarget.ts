import { useEffect, useRef } from 'react'
import { acquireAtlasImage } from '../../../../lib/atlasTexturePool'
import { rgba } from '../../../../lib/cssColors'
import { useRoleColours } from '../../../../lib/skins/useRoleColours'
import { assetUrl, useAsset } from '../../../../store/data'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { applyWangPaint, canonicalSolidGidForGid, floodTiles, terrainFlood, wangReach } from '../../wangAutoTile'
import { areaShared, REACH_AREA, tilesArea } from '@shared/mapLayers/area'
import { chunkKeysNear, chunkPart, tileOf } from '@shared/mapLayers/chunk'
import { spaceArea } from '@shared/maps'
import { failed } from '../../../../lib/notify'
import { fillHolding } from '../paintModes/fillHolding'
import { tileAt } from '@shared/mapLayers/tileGrid'
import type { MapStudioToolContext } from '../MapStudioTool'
import type { GhostTile, PaintTarget } from '../paintModes/PaintTarget'
import { brushTable, currentTileLayer, inTileset, paintArea, paintTiles, sampledTile, type TerrainBrushOptions } from '../terrainBrush'

/**
 * The active tile layer as Paint and Erase paint it: terrain tiles blended with the tileset's blend data, its preview
 * drawn with the tileset's own pictures. Null when the map has no tile layer.
 */
export function useTerrainTarget({ ctx, opts, setOpts }: ToolProps<MapStudioToolContext, TerrainBrushOptions>): PaintTarget | null {
  const { colours } = useRoleColours()
  const layer = ctx.activeTileLayer
  const tileset = ctx.activeTileset
  const firstGid = tileset?.first ?? 1
  const tilesetAsset = useAsset(tileset?.image ?? '')
  const tilesetUrl = tilesetAsset ? assetUrl(tilesetAsset) : ''
  const image = useRef<HTMLImageElement | null>(null)

  useEffect(() => {
    image.current = null
    if (!tilesetUrl) return
    let alive = true
    const release = acquireAtlasImage(tilesetUrl, (img) => {
      if (alive) image.current = img
    })
    return () => {
      alive = false
      image.current = null
      release()
    }
  }, [tilesetUrl])

  if (!layer) return null

  /** Draws what a tile will become: its art from the tileset, or a mark where it is cleared. */
  const drawTile = (gid: number) => (draw: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
    if (gid <= 0) {
      draw.fillStyle = rgba(colours.alert, 0.42)
      draw.fillRect(x, y, w, h)
      draw.strokeStyle = colours.alert
      draw.lineWidth = 1
      draw.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
      return
    }
    const img = image.current
    if (tileset && img && inTileset(tileset, gid)) {
      const local = gid - tileset.first
      const cols = Math.max(1, tileset.columns)
      const sx = tileset.margin + (local % cols) * (tileset.tile.w + tileset.spacing)
      const sy = tileset.margin + Math.floor(local / cols) * (tileset.tile.h + tileset.spacing)
      draw.imageSmoothingEnabled = false
      draw.globalAlpha = 0.88
      draw.drawImage(img, sx, sy, tileset.tile.w, tileset.tile.h, x, y, w, h)
      draw.globalAlpha = 1
      return
    }
    draw.fillStyle = rgba(colours.cyan, 0.42)
    draw.fillRect(x, y, w, h)
  }

  const area = spaceArea(ctx.map)

  return {
    // Anywhere can be painted: the map grows to hold it. A fill keeps to the map, or it would never end.
    area: REACH_AREA,
    stamp: opts.stamp,
    openStamps: ctx.openGenerator,
    holding: () => opts.gid !== null,
    paint: (tiles, erase, live) => void paintTiles(ctx, opts, layer.id, tiles, erase, live).catch(failed('Could not paint')),
    sameArea: (col, row) => floodTiles(layer, area, col, row, firstGid, brushTable(ctx, opts), (c, r) => ctx.holdsTile(layer.id, c, r)),
    fill: async (col, row, erase) => {
      const flood = terrainFlood(() => currentTileLayer(ctx, layer), area, col, row, firstGid, brushTable(ctx, opts), (c, r) => ctx.holdsTile(layer.id, c, r))
      if (flood) await fillHolding(ctx, layer.id, flood, (tiles) => paintTiles(ctx, opts, layer.id, tiles, erase))
    },
    pick: (col, row) => {
      const gid = sampledTile(ctx, opts, layer, firstGid, col, row)
      if (gid !== null) setOpts({ gid })
    },
    holds: (tile) => {
      const gid = tileAt(layer, ...tileOf(tile))
      if (gid <= 0 || opts.gid === null) return false
      const table = brushTable(ctx, opts)
      return (table ? canonicalSolidGidForGid(table, gid, firstGid) : gid) === opts.gid
    },
    ghost: (tiles, erase) => {
      const paintGid = erase ? 0 : opts.gid
      if (paintGid === null) return []
      const table = brushTable(ctx, opts)
      const within = paintArea(ctx, tiles, erase)
      const next = applyWangPaint({ layer, area: within, firstGid, tiles, paintGid, table, islandCollar: opts.collar })
      // Only the tiles around the paint, in the chunks it changed (each a new chunk; the rest are shared), are compared.
      const out: GhostTile[] = []
      const reach = wangReach(table)
      const painted = tilesArea(tiles)
      const around = painted && areaShared(within, { column: painted.column - reach, row: painted.row - reach, columns: painted.columns + reach * 2, rows: painted.rows + reach * 2 })
      if (!around) return out
      for (const key of chunkKeysNear(within, tiles, reach)) {
        const chunk = chunkPart(around, key)
        if (!chunk || next.chunks[key] === layer.chunks[key]) continue
        for (let r = chunk.row; r < chunk.row + chunk.rows; r++) {
          for (let c = chunk.column; c < chunk.column + chunk.columns; c++) {
            const now = tileAt(next, c, r)
            if (now !== tileAt(layer, c, r)) out.push({ column: c, row: r, draw: drawTile(now) })
          }
        }
      }
      return out
    }
  }
}

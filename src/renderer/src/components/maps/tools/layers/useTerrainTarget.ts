import { useEffect, useMemo, useRef } from 'react'
import { acquireAtlasImage } from '../../../../lib/atlasTexturePool'
import { rgba } from '../../../../lib/cssColors'
import { useRoleColours } from '../../../../lib/skins/useRoleColours'
import { assetUrl, useAsset } from '../../../../store/data'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { applyWangPaint, canonicalSolidGidForGid, floodTiles, terrainFamilyKey, terrainFlood, wangReach } from '../../wangAutoTile'
import { areaShared, REACH_AREA, tilesArea } from '@shared/mapLayers/area'
import { chunkKeysNear, chunkPart, tileOf, wholeChunksOf } from '@shared/mapLayers/chunk'
import { spaceArea } from '@shared/maps'
import { failed } from '../../../../lib/notify'
import { fillHolding } from '../paintModes/fillHolding'
import { tileAt } from '@shared/mapLayers/tileGrid'
import type { MapStudioToolContext } from '../MapStudioTool'
import type { GhostTile, PaintTarget } from '../paintModes/PaintTarget'
import { brushTable, currentTileLayer, inTileset, paintArea, paintTiles, sampledTile, settlePaintedTiles, terrainMixStops, type TerrainBrushOptions } from '../terrainBrush'

/**
 * The active tile layer as Paint and Erase paint it: terrain tiles blended with the tileset's blend data, its preview
 * drawn with the tileset's own pictures. Null when the map has no tile layer.
 *
 * Returns a referentially stable `PaintTarget` per `(layerId, stamp)` so unrelated studio renders never recompute hover ghosts.
 */
export function useTerrainTarget({ ctx, opts, setOpts }: ToolProps<MapStudioToolContext, TerrainBrushOptions>): PaintTarget | null {
  const { colours } = useRoleColours()
  const layer = ctx.activeTileLayer
  const layerId = layer?.id ?? null
  const tileset = ctx.activeTileset
  const tilesetAsset = useAsset(tileset?.image ?? '')
  const tilesetUrl = tilesetAsset ? assetUrl(tilesetAsset) : ''
  const image = useRef<HTMLImageElement | null>(null)
  const latest = useRef({ ctx, opts, setOpts, colours, layer, tileset })
  latest.current = { ctx, opts, setOpts, colours, layer, tileset }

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

  return useMemo<PaintTarget | null>(() => {
    if (!layerId) return null

    const drawTile = (gid: number) => (draw: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) => {
      const { colours: col, tileset: set } = latest.current
      if (gid <= 0) {
        draw.fillStyle = rgba(col.alert, 0.42)
        draw.fillRect(x, y, w, h)
        draw.strokeStyle = col.alert
        draw.lineWidth = 1
        draw.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1)
        return
      }
      const img = image.current
      if (set && img && inTileset(set, gid)) {
        const local = gid - set.first
        const cols = Math.max(1, set.columns)
        const sx = set.margin + (local % cols) * (set.tile.w + set.spacing)
        const sy = set.margin + Math.floor(local / cols) * (set.tile.h + set.spacing)
        draw.imageSmoothingEnabled = false
        draw.globalAlpha = 0.88
        draw.drawImage(img, sx, sy, set.tile.w, set.tile.h, x, y, w, h)
        draw.globalAlpha = 1
        return
      }
      draw.fillStyle = rgba(col.cyan, 0.42)
      draw.fillRect(x, y, w, h)
    }

    return {
      // Anywhere can be painted: the map grows to hold it. A fill keeps to the sections the map reaches, or it would never end.
      area: REACH_AREA,
      stamp: opts.stamp,
      openStamps: () => latest.current.ctx.openGenerator(),
      holding: () => terrainMixStops(latest.current.opts).length > 0,
      paint: (tiles, erase, live, seed) => {
        const { ctx: c, opts: o } = latest.current
        return paintTiles(c, o, layerId, tiles, erase, live, seed).catch(failed('Could not paint'))
      },
      settle: (tiles) => {
        const { ctx: c, opts: o } = latest.current
        return settlePaintedTiles(c, o, layerId, tiles).catch(failed('Could not finish painting'))
      },
      sameArea: (col, row) => {
        const { ctx: c, opts: o, layer: l, tileset: set } = latest.current
        if (!l) return []
        const now = currentTileLayer(c, l)
        return floodTiles(now, wholeChunksOf(spaceArea(c.current())), col, row, set?.first ?? 1, brushTable(c, o), (tc, tr) => c.holdsTile(layerId, tc, tr))
      },
      matcherAt: (col, row) => {
        const { ctx: c, opts: o, layer: l, tileset: set } = latest.current
        if (!l) return () => false
        const firstGid = set?.first ?? 1
        const table = brushTable(c, o)
        const seedKey = terrainFamilyKey(tileAt(currentTileLayer(c, l), col, row), firstGid, table)
        return (tile) => {
          const { ctx: cc, layer: ll } = latest.current
          if (!ll) return false
          const [tc, tr] = tileOf(tile)
          return terrainFamilyKey(tileAt(currentTileLayer(cc, ll), tc, tr), firstGid, table) === seedKey
        }
      },
      fill: async (col, row, erase) => {
        const { ctx: c, opts: o, layer: l, tileset: set } = latest.current
        if (!l) return
        const flood = terrainFlood(() => currentTileLayer(c, l), wholeChunksOf(spaceArea(c.current())), col, row, set?.first ?? 1, brushTable(c, o), (tc, tr) => c.holdsTile(layerId, tc, tr))
        if (flood) await fillHolding(c, layerId, flood, (tiles) => paintTiles(c, o, layerId, tiles, erase))
      },
      pick: (col, row) => {
        const { ctx: c, opts: o, setOpts: patch, layer: l, tileset: set } = latest.current
        if (!l) return
        const gid = sampledTile(c, o, currentTileLayer(c, l), set?.first ?? 1, col, row)
        if (gid !== null) patch({ gid, mix: [{ value: String(gid), share: 1 }] })
      },
      holds: (tile) => {
        const { ctx: c, opts: o, layer: l, tileset: set } = latest.current
        const stops = terrainMixStops(o)
        if (!l || stops.length === 0) return false
        const gid = tileAt(currentTileLayer(c, l), ...tileOf(tile))
        if (gid <= 0) return false
        const table = brushTable(c, o)
        const solidGid = table ? canonicalSolidGidForGid(table, gid, set?.first ?? 1) : gid
        return stops.some((s) => s.gid === solidGid)
      },
      ghost: (tiles, erase, seed) => {
        const { ctx: c, opts: o, layer: l, tileset: set } = latest.current
        const stops = erase ? [] : terrainMixStops(o)
        const paintGid = erase ? 0 : (stops[0]?.gid ?? o.gid)
        if (!l || paintGid === null) return []
        const curLayer = currentTileLayer(c, l)
        const firstGid = set?.first ?? 1
        const table = brushTable(c, o)
        const within = paintArea(c, tiles, erase)
        const next = applyWangPaint({
          layer: curLayer,
          area: within,
          firstGid,
          tiles,
          paintGid,
          paintMix: stops.length > 1 ? stops : undefined,
          seed,
          table,
          islandCollar: o.collar
        })
        // Only the tiles around the paint, in the chunks it changed (each a new chunk; the rest are shared), are compared.
        const out: GhostTile[] = []
        const reach = wangReach(table)
        const painted = tilesArea(tiles)
        const around = painted && areaShared(within, { column: painted.column - reach, row: painted.row - reach, columns: painted.columns + reach * 2, rows: painted.rows + reach * 2 })
        if (!around) return out
        for (const key of chunkKeysNear(within, tiles, reach)) {
          const chunk = chunkPart(around, key)
          if (!chunk || next.chunks[key] === curLayer.chunks[key]) continue
          for (let r = chunk.row; r < chunk.row + chunk.rows; r++) {
            for (let col = chunk.column; col < chunk.column + chunk.columns; col++) {
              const now = tileAt(next, col, r)
              if (now !== tileAt(curLayer, col, r)) out.push({ column: col, row: r, draw: drawTile(now) })
            }
          }
        }
        return out
      }
    }
  }, [layerId, opts.stamp])
}

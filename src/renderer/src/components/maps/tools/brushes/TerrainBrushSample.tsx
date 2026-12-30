import { useEffect, useMemo, useRef } from 'react'
import type { Tileset } from '@shared/maps'
import type { BlendTable } from '@shared/tilesetBlend'
import { areaFrom0 } from '@shared/mapLayers/area'
import { tileOf } from '@shared/mapLayers/chunk'
import { eachTile, type TileGrid } from '@shared/mapLayers/tileGrid'
import { acquireAtlasImage } from '../../../../lib/atlasTexturePool'
import { rgba } from '../../../../lib/cssColors'
import { useRoleColours } from '../../../../lib/skins/useRoleColours'
import { assetUrl, useAsset } from '../../../../store/data'
import type { ToolProps } from '../../../canvasEditor/toolRegistry'
import { drawTilesetTile } from '../../tilesetTile'
import { applyWangPaint, canonicalSolidGidForGid, lineBrushTiles, rectTiles } from '../../wangAutoTile'
import type { MapStudioToolContext } from '../MapStudioTool'
import { findPaintMode, type PaintSpot, type PaintTarget } from '../paintModes'
import { brushTable, inTileset, terrainMixStops, type TerrainBrushOptions } from '../terrainBrush'

/** The picture is this many times wider than it is tall. */
const ASPECT = 1.65
/** The most rows of tiles it shows, however big the brush. */
const MAX_ROWS = 40
/** Pixels a tile is drawn at. */
const TILE_PX = 16
const SEED = 7
const EMPTY: TileGrid = { chunks: {} }

/** How many tiles apart the map is read to find its commonest ground, and the most chunks read. */
const READ_EVERY = 97
const READ_CHUNKS = 32

/** The plain tiles of the terrains on the layer, the commonest first, from a scattering of its loaded tiles. */
function groundsOn(layer: TileGrid, set: Tileset, table: BlendTable | null): number[] {
  const counts = new Map<number, number>()
  for (const chunk of Object.values(layer.chunks).slice(0, READ_CHUNKS)) {
    for (let i = 0; i < chunk.length; i += READ_EVERY) {
      const tile = chunk[i] ?? 0
      if (!inTileset(set, tile)) continue
      const gid = table ? canonicalSolidGidForGid(table, tile, set.first) : tile
      counts.set(gid, (counts.get(gid) ?? 0) + 1)
    }
  }
  return [...counts].sort((a, b) => b[1] - a[1]).map(([gid]) => gid)
}

/** The terrain brush drawn as it is set: what its mode, shape, size, mix and edges lay down, in the tileset's own tiles. */
export function TerrainBrushSample({ ctx, opts }: ToolProps<MapStudioToolContext, TerrainBrushOptions>) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { colours } = useRoleColours()
  const set = ctx.activeTileset
  const asset = useAsset(set?.image ?? '')
  const url = asset ? assetUrl(asset) : ''
  const mode = findPaintMode(opts.mode)
  const rows = Math.min(MAX_ROWS, mode?.sampleRows(opts) ?? 0)
  const columns = Math.round(rows * ASPECT)
  const table = brushTable(ctx, opts)
  const layer = ctx.activeTileLayer
  // Read once for a layer, not again for each stroke on it.
  const grounds = useMemo(() => (layer && set ? groundsOn(layer, set, table) : []), [layer?.id, set, table])
  // Painted on the ground this map has most of (or another of its terrains), so what it does to the edges shows; on nothing until something is held.
  const held = terrainMixStops(opts).map((s) => s.gid)
  const others = ctx.terrain.items.flatMap((t) => (set && inTileset(set, t.gid) ? [t.gid] : []))
  const ground = held.length ? ([...grounds, ...others].find((gid) => !held.includes(gid)) ?? null) : null

  const shown = useMemo(() => {
    if (!mode) return null
    const area = areaFrom0(columns, rows)
    const target: PaintTarget = {
      area,
      stamp: opts.stamp,
      holding: () => true,
      paint: () => undefined,
      sameArea: () => rectTiles(1, 1, columns - 2, rows - 2, area),
      matcherAt: () => () => true,
      fill: async () => undefined,
      pick: () => undefined,
      holds: () => false,
      ghost: () => []
    }
    const spot: PaintSpot = {
      target,
      brush: opts,
      footprint: (c0, r0, c1, r1) => lineBrushTiles(c0, r0, c1, r1, opts.size, area, { shape: opts.shape, falloff: opts.falloff, density: opts.density, seed: SEED })
    }
    const tiles = mode.sample(spot)
    const stops = terrainMixStops(opts)
    const firstGid = set?.first ?? 1
    const under = ground === null ? EMPTY : applyWangPaint({ layer: EMPTY, area, firstGid, tiles: rectTiles(0, 0, columns - 1, rows - 1, area), paintGid: ground, table })
    const painted = stops[0]
      ? applyWangPaint({ layer: under, area, firstGid, tiles, paintGid: stops[0].gid, paintMix: stops.length > 1 ? stops : undefined, seed: SEED, table, islandCollar: opts.collar })
      : under
    return { tiles, painted, held: stops.length > 0 }
  }, [mode, columns, rows, opts, set, ground, table])

  useEffect(() => {
    const draw = canvas.current?.getContext('2d')
    if (!draw || !shown) return
    const paint = (img: HTMLImageElement | null) => {
      draw.clearRect(0, 0, columns * TILE_PX, rows * TILE_PX)
      if (img && set) {
        eachTile(shown.painted, (c, r, gid) => {
          if (inTileset(set, gid)) drawTilesetTile(draw, set, img, gid, c * TILE_PX, r * TILE_PX, TILE_PX, TILE_PX)
        })
      }
      // With nothing held, or no tileset picture to draw it with, only where it would paint is shown.
      if (img && shown.held) return
      draw.fillStyle = rgba(colours.accent, 0.6)
      for (const tile of shown.tiles) {
        const [c, r] = tileOf(tile)
        draw.fillRect(c * TILE_PX, r * TILE_PX, TILE_PX - 1, TILE_PX - 1)
      }
    }
    paint(null)
    if (!url) return
    let alive = true
    const release = acquireAtlasImage(url, (img) => {
      if (alive) paint(img)
    })
    return () => {
      alive = false
      release()
    }
  }, [shown, set, url, colours, columns, rows])

  if (!shown) return null
  return <canvas ref={canvas} width={columns * TILE_PX} height={rows * TILE_PX} role="img" aria-label="The brush as it is set" className="block h-full w-full object-cover" />
}

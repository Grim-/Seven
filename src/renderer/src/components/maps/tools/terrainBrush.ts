import type { BlendTable } from '@shared/tilesetBlend'
import { spaceArea, type MapSpace, type TileLayerData, type Tileset } from '@shared/maps'
import type { TileArea } from '@shared/mapLayers'
import { areaHolding } from '@shared/mapLayers/area'
import { tileLayersIn } from '@shared/mapLayers/tileLayers'
import type { TerrainCatalogTile } from '../TilesetTileThumb'
import { applyWangPaint, canonicalSolidGidForGid, wangReach, type TerrainMixStop } from '../wangAutoTile'
import { tileAt } from '@shared/mapLayers/tileGrid'
import type { BrushMixEntry } from './brushes/MapBrush'
import type { PaintBrushOptions } from './paintModes/PaintTarget'
import type { ActiveTerrainStamp, MapStudioToolContext } from './MapStudioTool'
import { BRUSH_PAINT_MODE } from './paintModes/defs/BrushPaintMode'

/** The terrain brush Paint and Erase share. */
export interface TerrainBrushOptions extends PaintBrushOptions {
  /** Primary terrain tile GID (first entry of `mix`); null when holding nothing. */
  gid: number | null
  /** Multi-terrain weighted mix (`Ctrl+Click` in the palette adds/removes terrains, weighted via `WeightRibbon`). */
  mix: BrushMixEntry[]
  wang: boolean
  collar: boolean
  stamp: ActiveTerrainStamp | null
}

export function defaultTerrainBrush(): TerrainBrushOptions {
  return { gid: null, mix: [], mode: BRUSH_PAINT_MODE.id, size: 1, shape: 'circle', falloff: 0, density: 1, wang: true, collar: true, stamp: null }
}

/** Resolves the active weighted terrain stops from `opts` (`mix` when populated, falling back to single `gid`). */
export function terrainMixStops(opts: Pick<TerrainBrushOptions, 'gid' | 'mix'>): TerrainMixStop[] {
  if (opts.mix && opts.mix.length > 0) {
    const parsed = opts.mix
      .map((m) => ({ gid: Number(m.value), share: m.share }))
      .filter((m) => Number.isFinite(m.gid) && m.gid > 0)
    if (parsed.length > 0) return parsed
  }
  return opts.gid !== null && opts.gid > 0 ? [{ gid: opts.gid, share: 1 }] : []
}

/** The active tileset's blend table when its picture blends terrains and the brush asks for it; null paints tiles as they are. */
export function brushTable(ctx: MapStudioToolContext, opts: TerrainBrushOptions): BlendTable | null {
  return opts.wang ? ctx.terrain.table : null
}

/** The area paint may go in: the map's, grown to the tiles painted; erasing never reaches past the map. */
export function paintArea(ctx: MapStudioToolContext, tiles: readonly number[], erase: boolean): TileArea {
  const area = spaceArea(ctx.map)
  return erase ? area : areaHolding(area, tiles)
}

/** Paints (or erases) `tiles` (`tileNumber`) on a layer with the brush, as one undo step unless `live`; settles once painted. */
export async function paintTiles(
  ctx: MapStudioToolContext,
  opts: TerrainBrushOptions,
  layerId: string,
  tiles: number[],
  erase: boolean,
  live?: boolean,
  seed?: number
): Promise<void> {
  const stops = erase ? [] : terrainMixStops(opts)
  const paintGid = erase ? 0 : (stops[0]?.gid ?? opts.gid)
  if (paintGid === null) return
  const firstGid = ctx.activeTileset?.first ?? 1
  const table = brushTable(ctx, opts)
  const area = paintArea(ctx, tiles, erase)
  await ctx.editTiles(
    layerId,
    tiles,
    (layer, batch) =>
      applyWangPaint({
        layer,
        area,
        firstGid,
        tiles: batch,
        paintGid,
        paintMix: stops.length > 1 ? stops : undefined,
        seed,
        table,
        islandCollar: opts.collar
      }),
    live,
    wangReach(table)
  )
}

/** Settles a finished live terrain brush stroke, syncing `paintMade` and studio draft once across all touched tiles. */
export async function settlePaintedTiles(ctx: MapStudioToolContext, opts: TerrainBrushOptions, layerId: string, tiles: readonly number[]): Promise<void> {
  await ctx.settleTiles(layerId, tiles, wangReach(brushTable(ctx, opts)))
}

/** Each map's tile layers by id, found once per map. */
const tileLayersOf = new WeakMap<MapSpace, Map<string, TileLayerData>>()

/** A tile layer as it is in the latest map (with the chunks loaded since); `layer` itself when the map no longer has it. */
export function currentTileLayer(ctx: MapStudioToolContext, layer: TileLayerData): TileLayerData {
  const map = ctx.current()
  const byId = tileLayersOf.get(map) ?? tileLayersOf.set(map, new Map(tileLayersIn(map.layers).map((l) => [l.id, l]))).get(map)!
  return byId.get(layer.id) ?? layer
}

/** The plain tile of the terrain at a tile of a layer, to paint with (Pick, Alt+click); null on an empty tile. */
export function sampledTile(ctx: MapStudioToolContext, opts: TerrainBrushOptions, layer: TileLayerData, firstGid: number, col: number, row: number): number | null {
  const sampled = tileAt(layer, col, row)
  if (sampled <= 0) return null
  const table = brushTable(ctx, opts)
  return table ? canonicalSolidGidForGid(table, sampled, firstGid) : sampled
}

/** Whether a tile number belongs to a tileset. */
export function inTileset(set: Tileset, gid: number): boolean {
  return gid >= set.first && gid < set.first + set.count
}

/** Picks a brush entry: its tileset becomes the active one first, so the brush blends with that tileset's data. */
export function pickEntry(ctx: MapStudioToolContext, setOpts: (patch: Partial<TerrainBrushOptions>) => void, entry: TerrainCatalogTile): void {
  if (entry.tileset && entry.tileset.id !== ctx.activeTileset?.id) ctx.pickTileset(entry.tileset.id)
  setOpts({ gid: entry.gid, mix: [{ value: String(entry.gid), share: 1 }] })
}

/** Brush entries under their tileset, in the map's tileset order. */
export function tilesetGroups(items: readonly TerrainCatalogTile[]): [Tileset, TerrainCatalogTile[]][] {
  const groups = new Map<string, [Tileset, TerrainCatalogTile[]]>()
  for (const item of items) {
    if (!item.tileset) continue
    const group = groups.get(item.tileset.id)
    if (group) group[1].push(item)
    else groups.set(item.tileset.id, [item.tileset, [item]])
  }
  return [...groups.values()]
}

/** Paint's tool id, which its keys' keybind ids are built on. */
export const PAINT_TOOL_ID = 'paint'

/** The largest brush, in tiles. */
export const BRUSH_MAX_SIZE = 25

/** A brush size kept to what a brush can be. */
export function brushSize(size: number): number {
  return Math.max(1, Math.min(BRUSH_MAX_SIZE, Math.round(size)))
}

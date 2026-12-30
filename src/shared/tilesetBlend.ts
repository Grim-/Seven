import type { ParsedWangTileset } from 'agent_map_gen'
import type { BlendCoast, SpriteAtlasMeta, TileBlend, TileCorners } from './spriteAtlas'

/** A blend table as the tile resolver reads it: terrain names, tiles by their corner key, and each terrain's plain tiles. */
export interface BlendTable {
  colors: string[]
  byCorners: Record<string, number[]>
  solid: Record<string, number[]>
  /** The sheet's coast, rung round painted land where it meets the coast's `against` terrains; null when it sets none. */
  coast: BlendCoast | null
}

/** The table of a sheet with no blend data: no terrains, so every tile is left empty. */
export const NO_BLEND_TABLE: BlendTable = { colors: [], byCorners: {}, solid: {}, coast: null }

const tables = new WeakMap<TileBlend, BlendTable>()
const tileToOwnCache = new WeakMap<BlendTable, Map<number, number>>()

/** Maps every 0-based local tile index in `table` (both solid and blended corner tiles) to its primary terrain index, or -1. */
export function blendTerrainOfTile(table: BlendTable, localTileId: number): number {
  if (localTileId < 0 || !table.colors.length) return -1
  let map = tileToOwnCache.get(table)
  if (!map) {
    map = new Map<number, number>()
    for (const [idxStr, ids] of Object.entries(table.solid)) {
      const idx = Number(idxStr)
      for (const tid of ids) map.set(tid, idx)
    }
    for (const [cornerKey, ids] of Object.entries(table.byCorners)) {
      const br = Number(cornerKey.split(',')[3])
      for (const tid of ids) if (!map.has(tid)) map.set(tid, br)
    }
    tileToOwnCache.set(table, map)
  }
  return map.get(localTileId) ?? -1
}

/** Whether blend data lists any blend tiles; without them the sheet is plain ground (each terrain drawn with its icon). */
export function hasBlendTiles(blend: TileBlend): boolean {
  for (const _ in blend.corners) return true
  return false
}

/**
 * A tileset picture's blend data as the resolver's table (made once per blend data). Plain ground, a sheet with
 * terrains but no blend tiles, draws each terrain with its icon tile.
 */
export function blendTable(blend: TileBlend): BlendTable {
  const known = tables.get(blend)
  if (known) return known
  const byCorners: Record<string, number[]> = {}
  const solid: Record<string, number[]> = {}
  const tiles = Object.keys(blend.corners)
    .map(Number)
    .sort((a, b) => a - b)
  for (const tile of tiles) {
    const corners = blend.corners[tile]
    ;(byCorners[corners.join(',')] ??= []).push(tile)
    if (corners[0] >= 0 && corners.every((c) => c === corners[0])) (solid[String(corners[0])] ??= []).push(tile)
  }
  if (!tiles.length) blend.terrains.forEach((t, i) => t.icon !== undefined && (solid[String(i)] = [t.icon]))
  const table = { colors: blend.terrains.map((t) => t.name), byCorners, solid, coast: blend.coast ?? null }
  tables.set(blend, table)
  return table
}

/** A tileset picture's resolver table; a picture with no blend data has none of its terrains. */
export function pictureBlendTable(atlas: SpriteAtlasMeta | null | undefined): BlendTable {
  return atlas?.blend ? blendTable(atlas.blend) : NO_BLEND_TABLE
}

/** A terrain's plain tile (by its index in the blend terrains): the first tile all four of whose corners are that terrain, or its icon on plain ground; null when it has none. */
export function plainTileAt(blend: TileBlend, index: number): number | null {
  return blendTable(blend).solid[String(index)]?.[0] ?? null
}

/**
 * A Tiled `.tsx` wangset as a picture's blend data: its terrains (each wangcolor's tile as the terrain's icon) and
 * each tile's four corners. Null when the file has no corner wangset.
 */
export function tsxBlend(parsed: ParsedWangTileset | null): TileBlend | null {
  if (!parsed || !parsed.colors.length) return null
  const terrains = parsed.colors.map((name, i) => (parsed.icons[i] >= 0 ? { name, icon: parsed.icons[i] } : { name }))
  const corners: Record<number, TileCorners> = {}
  for (const [key, tiles] of parsed.byCorners) {
    const [tl, tr, bl, br] = key.split(',').map((p) => (p === '' ? -1 : Number(p)))
    for (const tile of tiles) corners[tile] = [tl, tr, bl, br]
  }
  return { terrains, corners }
}

/** The tile shown as a terrain's picture: its icon, else its plain tile; null when it has neither. */
export function terrainPicture(blend: TileBlend, index: number): number | null {
  return blend.terrains[index]?.icon ?? plainTileAt(blend, index)
}

/** What a tileset picture's blend data amounts to, in a few words. */
export function blendStatus(atlas: SpriteAtlasMeta | null | undefined): string {
  const blend = atlas?.blend
  if (!blend) return 'No blend data'
  const terrains = `${blend.terrains.length} terrain${blend.terrains.length === 1 ? '' : 's'}`
  return hasBlendTiles(blend) ? `${terrains}, ${Object.keys(blend.corners).length} blend tiles` : `${terrains}, plain ground`
}

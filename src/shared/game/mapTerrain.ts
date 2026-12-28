import { childLayers, spaceArea, type MapData, type MapSpace, type MapLayer, type TileLayerData, type Tileset } from '../maps'
import { mapLayerType } from '../mapLayers'
import { GID_MASK, tileLayersIn } from '../mapLayers/tileLayers'
import { tileAt } from '../mapLayers/tileGrid'
import { areaShared, areaUnder, sameArea } from '../mapLayers/area'
import { chunkKeysOver, chunkPart } from '../mapLayers/chunk'
import type { TileArea } from '../mapLayers/collision'
import { wholeCut } from '../mapLayers/chunkCut'
import type { ChunkGrid } from '../mapLayers/chunkGrid'
import { NUMBER_PARTS, numberGrid } from '../mapLayers/numberGrid'
import { ChunkWriter } from '../mapLayers/sparseGrid'
import { tileTerrainOf, type SpriteAtlasMeta } from '../spriteAtlas'
import type { TerrainTypeDef } from './core/catalog'

/** A terrain type's group (land, water…): map cells never span two. Tiles with no terrain type are in group ''. */
export type TerrainDomain = string

/** Where a map's terrain comes from: each tileset picture's data, and the terrain type definitions. */
export interface TerrainSource {
  atlas(assetId: string): SpriteAtlasMeta | undefined
  terrainType(id: string): TerrainTypeDef | null
}

/** Each ground tile's terrain type and group. */
export interface MapTerrain {
  /** The tiles it covers: its map layer's area. */
  area: TileArea
  tileW: number
  tileH: number
  /** Per tile, an index into `types` (0 is no terrain type), kept by chunk: a chunk with no terrain type is not kept. */
  grid: ChunkGrid<number>
  /** Terrain type ids by index; index 0 is '' (none). */
  types: string[]
  /** Each type's group, by the same index. */
  groups: TerrainDomain[]
}

/** How much of a map each terrain group covers, largest first, as whole percentages. */
export type TerrainShares = { group: TerrainDomain; percent: number }[]

/** The map's ground layers only (what cells and terrain follow), keeping groups and map layers with their ground inside. */
export function groundLayers(layers: readonly MapLayer[]): MapLayer[] {
  return layers.filter((l) => mapLayerType(l).ground).map((l) => {
    const kids = childLayers(l)
    return kids ? ({ ...l, layers: groundLayers(kids) } as MapLayer) : l
  })
}

/** The terrain types a map's tiles have, numbered as they are first met (0 is none). */
export class TerrainTypes {
  readonly types = ['']
  readonly groups: TerrainDomain[] = ['']
  private readonly indexOf = new Map<string, number>([['', 0]])
  private readonly byGid = new Map<number, number>()
  private readonly sets: Tileset[]

  constructor(
    map: MapData,
    private readonly source: TerrainSource
  ) {
    this.sets = [...map.tilesets].sort((a, b) => b.first - a.first)
  }

  of(gid: number): number {
    const known = this.byGid.get(gid)
    if (known !== undefined) return known
    const set = this.sets.find((s) => s.first <= gid)
    const def = set ? this.source.terrainType(tileTerrainOf(this.source.atlas(set.image), gid - set.first)) : null
    let index = def ? this.indexOf.get(def.id) : 0
    if (def && index === undefined) {
      index = this.types.length
      this.types.push(def.id)
      this.groups.push(def.group)
      this.indexOf.set(def.id, index)
    }
    this.byGid.set(gid, index ?? 0)
    return index ?? 0
  }
}

/** The map's ground tile layers, topmost first: the topmost tile on a spot decides its terrain. */
export const terrainLayers = (map: MapSpace) =>
  tileLayersIn(groundLayers(map.layers)).reverse()

/**
 * The chunks a space has ground in: those its ground tile layers keep (`keys` says which), and those under its ground
 * pictures. What is made for all of a space's ground (its cells) walks these, never its whole area.
 */
export function groundChunks(map: MapSpace, keys: (layer: string) => readonly string[]): string[] {
  const area = spaceArea(map)
  const out = new Set(terrainLayers(map).flatMap((l) => keys(l.id)).filter((key) => chunkPart(area, key)))
  const walk = (layers: readonly MapLayer[], x: number, y: number) => {
    for (const layer of layers) {
      const at = { x: x + layer.offset.x, y: y + layer.offset.y }
      const kids = childLayers(layer)
      if (kids) {
        walk(kids, at.x, at.y)
        continue
      }
      const box = mapLayerType(layer).bounds(layer, map)
      if (box) for (const key of chunkKeysOver(areaUnder({ ...box, x: at.x + box.x, y: at.y + box.y }, map.tile), area)) out.add(key)
    }
  }
  walk(groundLayers(map.layers), 0, 0)
  return [...out]
}

/**
 * Each tile's terrain type number in the chunks `keys` of a map's `area`, `gidAt(key)` giving the gid on top
 * at a tile of that chunk (0 for none): only those chunks are visited, each once, and a chunk with no terrain type is not kept.
 */
function terrainChunks(area: TileArea, keys: Iterable<string>, typer: TerrainTypes, gidAt: (key: string) => (column: number, row: number) => number): ChunkGrid<number> {
  const cut = wholeCut(area)
  const writer = new ChunkWriter(cut, NUMBER_PARTS, {})
  for (const key of keys) {
    const chunk = chunkPart(area, key)
    if (!chunk) continue
    const gid = gidAt(key)
    for (let row = chunk.row; row < chunk.row + chunk.rows; row++) {
      for (let column = chunk.column; column < chunk.column + chunk.columns; column++) {
        const top = gid(column, row) & GID_MASK
        if (top) writer.set(column, row, typer.of(top))
      }
    }
  }
  return numberGrid(cut, writer.chunks())
}

/** The gid on top at a tile of these layers (topmost first), as `tile` reads each: 0 for none. */
const topGid = (layers: readonly TileLayerData[], tile: (layer: TileLayerData, column: number, row: number) => number) => (column: number, row: number) => {
  for (const layer of layers) {
    const gid = tile(layer, column, row) & GID_MASK
    if (gid) return gid
  }
  return 0
}

/**
 * Reads each ground tile's terrain type from its tileset picture; the topmost tile on a spot decides. Only the chunks its
 * ground layers keep are read. Null when the map has no tiles.
 */
export function mapTerrain(map: MapSpace, source: TerrainSource): MapTerrain | null {
  const layers = terrainLayers(map)
  if (!layers.length) return null
  const area = spaceArea(map)
  const typer = new TerrainTypes(map, source)
  const keys = new Set(layers.flatMap((l) => Object.keys(l.chunks)))
  const grid = terrainChunks(area, keys, typer, () => topGid(layers, tileAt))
  return { area, tileW: Math.max(1, map.tile.w), tileH: Math.max(1, map.tile.h), grid, types: typer.types, groups: typer.groups }
}

const sharesOf = (counts: Map<TerrainDomain, number>, total: number): TerrainShares =>
  [...counts].filter(([, n]) => n > 0).map(([group, n]) => ({ group, percent: Math.round((n / (total || 1)) * 100) })).sort((a, b) => b.percent - a.percent)

/** Each group's tiles in a chunk of type numbers (`groups` by number), added to `counts`; how many tiles that was. Those with no type are left out: they may lie past the map's edge. */
function countGroups(part: ArrayLike<number>, groups: readonly TerrainDomain[], counts: Map<TerrainDomain, number>): number {
  let counted = 0
  for (let i = 0; i < part.length; i++) {
    if (!part[i]) continue
    counts.set(groups[part[i]], (counts.get(groups[part[i]]) ?? 0) + 1)
    counted++
  }
  return counted
}

/** How much of the map each group covers, largest first, as whole percentages: added up chunk by chunk, every tile with no terrain type in group ''. */
export function terrainShares(terrain: MapTerrain): TerrainShares {
  const counts = new Map<TerrainDomain, number>()
  let counted = 0
  for (const key of terrain.grid.keys()) counted += countGroups(terrain.grid.chunk(key)!, terrain.groups, counts)
  const total = terrain.area.columns * terrain.area.rows
  counts.set('', (counts.get('') ?? 0) + total - counted)
  return sharesOf(counts, total)
}

/** A stored map's chunks, read on asking: which chunks each layer keeps, and some of them read (nothing for a chunk a layer doesn't keep). */
export interface ChunkRead {
  keys(layer: string): readonly string[]
  read(want: Record<string, string[]>): Record<string, Record<string, unknown>>
}

/**
 * `terrainShares` of a map read a chunk at a time: `outline` is the map without its tiles, and `read` gives its ground
 * tile layers' chunks. Only the chunks they keep are read, one at a time. Null when the map has no tiles.
 */
export function chunkedTerrainShares(outline: MapSpace, source: TerrainSource, read: ChunkRead): TerrainShares | null {
  const typer = new TerrainTypes(outline, source)
  const counts = new Map<TerrainDomain, number>()
  let counted = 0
  if (!eachChunkedTerrain(outline, typer, read, (key, part) => (counted += countGroups(part.chunk(key) ?? [], typer.groups, counts)))) return null
  const { columns, rows } = spaceArea(outline)
  const total = columns * rows
  counts.set('', (counts.get('') ?? 0) + total - counted)
  return sharesOf(counts, total)
}

/**
 * `mapTerrain` of a map read a chunk at a time: `outline` is the map without its tiles, and `read` gives its ground tile
 * layers' chunks. Only the chunks they keep are read, one at a time; what is kept is the terrain of those chunks alone.
 * Null when the map has no tiles.
 */
export function chunkedMapTerrain(outline: MapSpace, source: TerrainSource, read: ChunkRead): MapTerrain | null {
  const typer = new TerrainTypes(outline, source)
  const kept: Record<string, ArrayLike<number>> = {}
  const visited = eachChunkedTerrain(outline, typer, read, (key, part) => {
    const types = part.chunk(key)
    if (types) kept[key] = types
  })
  if (!visited) return null
  const area = spaceArea(outline)
  return { area, tileW: Math.max(1, outline.tile.w), tileH: Math.max(1, outline.tile.h), grid: numberGrid(wholeCut(area), kept), types: typer.types, groups: typer.groups }
}

/**
 * The terrain of each chunk a map's ground tile layers keep (`read`), one at a time: `visit` gets its key and a grid
 * holding that chunk's type numbers (`typer`'s) alone. Returns the chunks visited, or null when the map has no tiles.
 */
export function eachChunkedTerrain(outline: MapSpace, typer: TerrainTypes, read: ChunkRead, visit: (key: string, part: ChunkGrid<number>) => void): Set<string> | null {
  const area = spaceArea(outline)
  return eachChunkedTop(outline, read, null, (key, gidAt) => visit(key, terrainChunks(area, [key], typer, () => gidAt)))
}

/**
 * The gid on top at each tile (0 for none) of a map's ground tile layers, read a chunk at a time (`read`): `visit` gets
 * each chunk's key with a reader of that chunk alone. Only the chunks `only` names (all those the layers keep, when
 * null) are read, one at a time. Returns the chunks visited, or null when the map has no tiles.
 */
export function eachChunkedTop(
  outline: MapSpace,
  read: ChunkRead,
  only: Iterable<string> | null,
  visit: (key: string, gidAt: (column: number, row: number) => number) => void
): Set<string> | null {
  const layers = terrainLayers(outline)
  if (!layers.length) return null
  const keys = new Set(only ?? layers.flatMap((l) => read.keys(l.id)))
  for (const key of keys) {
    const got = read.read(Object.fromEntries(layers.map((l) => [l.id, [key]])))
    const held = layers.map((l) => ({ ...l, chunks: Array.isArray(got[l.id]?.[key]) ? { [key]: got[l.id][key] as readonly number[] } : {} }))
    visit(key, topGid(held, tileAt))
  }
  return keys
}

/** Whether two terrains have the same type at every tile, chunk by chunk (only the chunks either keeps are read). */
export function sameTerrainGrid(a: MapTerrain, b: MapTerrain): boolean {
  if (!sameArea(a.area, b.area) || a.tileW !== b.tileW || a.tileH !== b.tileH) return false
  for (const key of new Set([...a.grid.keys(), ...b.grid.keys()])) if (!sameTypes(a, b, a.grid.chunk(key), b.grid.chunk(key))) return false
  return true
}

/** Whether one chunk has the same types in two terrains (`first` / `second`: its type numbers in each, null where it isn't kept). */
export function sameTypes(a: Pick<MapTerrain, 'types'>, b: Pick<MapTerrain, 'types'>, first: ArrayLike<number> | null, second: ArrayLike<number> | null): boolean {
  const length = Math.max(first?.length ?? 0, second?.length ?? 0)
  for (let i = 0; i < length; i++) if (a.types[first?.[i] ?? 0] !== b.types[second?.[i] ?? 0]) return false
  return true
}

/** The terrain over a tile area of a map: each group's share of it and, when asked for, each of its tiles' type (`rows`, row by row, numbers into `types`; 0 is none). */
export interface AreaTerrain {
  area: TileArea
  shares: TerrainShares
  types: string[]
  rows: number[][] | null
}

/**
 * `AreaTerrain` of a tile area of a map read a chunk at a time (`read`; `outline` is the map without its tiles), kept to
 * the map's edge. Only the chunks the area reaches are read, one at a time; `rows` is made only when `tiles` is asked
 * for, so a caller asks for it only over a small area. Null when the map has no tiles or the area misses it.
 */
export function areaTerrain(outline: MapSpace, source: TerrainSource, read: ChunkRead, area: TileArea, tiles: boolean): AreaTerrain | null {
  const layers = terrainLayers(outline)
  if (!layers.length) return null
  const inside = areaShared(spaceArea(outline), area)
  if (!inside) return null
  const typer = new TerrainTypes(outline, source)
  const counts = new Map<TerrainDomain, number>()
  const grid = tiles ? Array.from({ length: inside.rows }, () => new Array<number>(inside.columns).fill(0)) : null
  let counted = 0
  eachChunkedTop(outline, read, chunkKeysOver(inside), (key, gidAt) => {
    const chunk = chunkPart(inside, key)
    if (!chunk) return
    for (let r = chunk.row; r < chunk.row + chunk.rows; r++) {
      for (let c = chunk.column; c < chunk.column + chunk.columns; c++) {
        const top = gidAt(c, r) & GID_MASK
        const type = top ? typer.of(top) : 0
        counts.set(typer.groups[type], (counts.get(typer.groups[type]) ?? 0) + 1)
        counted++
        if (grid) grid[r - inside.row][c - inside.column] = type
      }
    }
  })
  const total = inside.columns * inside.rows
  counts.set('', (counts.get('') ?? 0) + total - counted)
  return { area: inside, shares: sharesOf(counts, total), types: typer.types, rows: grid }
}

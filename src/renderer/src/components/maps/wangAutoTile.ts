import { brushShapeOf } from '@shared/extensions/brushes'
import { blendTerrainOfTile, type BlendTable } from '@shared/tilesetBlend'
import { TileWriter, tileAt, type TileGrid } from '@shared/mapLayers/tileGrid'
import { TileFlood } from '@shared/mapLayers/tileFlood'
import { areaHolds, areaShared } from '@shared/mapLayers/area'
import { tileNumber, tileOf } from '@shared/mapLayers/chunk'
import type { TileArea } from '@shared/mapLayers/collision'

/**
 * Flood-fill equivalence families so clicking anywhere in a generated meadow
 * (mixed Grass / Grass_Light) or ocean (Water_Sea variants) fills the entire contiguous area seamlessly.
 */
const TERRAIN_FAMILY: Record<string, string> = {
  Grass: 'grass',
  Grass_Light: 'grass',
  Grass_Dark: 'grass_dark',
  Dirt_Tan: 'dirt',
  Dirt_Brown: 'dirt',
  Water_Sea: 'sea',
  Water_Deep: 'sea'
}

interface WangLookup {
  colors: string[]
  byCorners: Record<string, number[]>
  solid: Record<string, number[]>
  /** Maps any 0-based tile id in the table to its bottom-right (`own`) terrain index. */
  tileIdToOwn: Map<number, number>
  /** Terrains that share at least one transition tile in `byCorners` with each terrain index. */
  partners: Map<number, Set<number>>
  /** Cached best go-between terrain index for non-blending pairs `"a:b"`. */
  bridgeCache: Map<string, number>
}

const lookups = new WeakMap<BlendTable, WangLookup>()

/** The paint lookup of a tileset picture's blend table (made once per table). */
function wangLookup(table: BlendTable): WangLookup {
  const known = lookups.get(table)
  if (known) return known
  const { colors, byCorners, solid } = table
  const tileIdToOwn = new Map<number, number>()
  const partners = new Map<number, Set<number>>()
  const link = (a: number, b: number) => {
    if (a < 0 || b < 0 || a === b) return
    let s = partners.get(a)
    if (!s) partners.set(a, (s = new Set()))
    s.add(b)
  }
  for (const [idxStr, ids] of Object.entries(solid)) for (const tid of ids) tileIdToOwn.set(tid, Number(idxStr))
  for (const [cornerKey, ids] of Object.entries(byCorners)) {
    const cs = cornerKey.split(',').map(Number)
    const br = cs[3]
    for (const tid of ids) if (!tileIdToOwn.has(tid)) tileIdToOwn.set(tid, br)
    for (let i = 0; i < cs.length; i++) {
      for (let j = i + 1; j < cs.length; j++) {
        link(cs[i], cs[j])
        link(cs[j], cs[i])
      }
    }
  }
  const lookup: WangLookup = { colors, byCorners, solid, tileIdToOwn, partners, bridgeCache: new Map() }
  lookups.set(table, lookup)
  return lookup
}

/** Finds a terrain in `lookup` that blends with both `a` and `b` (preferring the one with the most partners); -1 when none exists. */
function goBetweenFor(lookup: WangLookup, a: number, b: number): number {
  const key = a < b ? `${a}:${b}` : `${b}:${a}`
  const cached = lookup.bridgeCache.get(key)
  if (cached !== undefined) return cached
  let best = -1
  let bestCount = -1
  for (const [t, set] of lookup.partners) {
    if (!set.has(a) || !set.has(b)) continue
    if (set.size > bestCount || (set.size === bestCount && t < best)) {
      best = t
      bestCount = set.size
    }
  }
  lookup.bridgeCache.set(key, best)
  return best
}

function fastHash(x: number, y: number, seed = 1337): number {
  let h = (seed ^ (x * 374761393) ^ (y * 668265263)) >>> 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * Picks the blend tile id (0-based before `firstGid`) for 4 terrain corners `[tl, tr, bl, br]` using the subset
 * fallback strategy from `agent_map_gen/WangResolver.js`; -1 when no tile fits.
 */
function pickWangTileId(lookup: WangLookup, tl: number, tr: number, bl: number, br: number, x: number, y: number): number {
  const { byCorners, solid } = lookup
  const corners = [tl, tr, bl, br]
  const exact = byCorners[`${tl},${tr},${bl},${br}`]
  if (exact && exact.length > 0) {
    return exact[fastHash(x, y) % exact.length]
  }

  const own = br
  const foreign: number[] = []
  for (let i = 0; i < 4; i++) {
    if (corners[i] !== own) foreign.push(i)
  }

  // Try replacing minimal subsets of incompatible corners with `own`
  const subsets: number[][] = []
  const maxMask = 1 << foreign.length
  for (let mask = 1; mask < maxMask; mask++) {
    const sub: number[] = []
    for (let bit = 0; bit < foreign.length; bit++) {
      if (mask & (1 << bit)) sub.push(foreign[bit])
    }
    subsets.push(sub)
  }
  subsets.sort((a, b) => a.length - b.length)

  for (const replace of subsets) {
    const next = [...corners]
    for (const idx of replace) next[idx] = own
    const matches = byCorners[`${next[0]},${next[1]},${next[2]},${next[3]}`]
    if (matches && matches.length > 0) {
      return matches[fastHash(x, y) % matches.length]
    }
  }

  const solids = solid[String(own)]
  if (solids && solids.length > 0) {
    return solids[fastHash(x, y) % solids.length]
  }
  return -1
}

/** The blend terrain index a tile shows (its bottom-right corner); -1 for none. */
export function terrainIndexOfGid(table: BlendTable, gid: number, firstGid: number): number {
  if (gid <= 0) return -1
  return blendTerrainOfTile(table, gid - firstGid)
}

/** The plain tile of the terrain a tile shows; the tile itself when it shows none. */
export function canonicalSolidGidForGid(table: BlendTable, gid: number, firstGid: number): number {
  const idx = terrainIndexOfGid(table, gid, firstGid)
  if (idx < 0) return gid
  const solids = table.solid[String(idx)]
  return solids && solids.length > 0 ? solids[0] + firstGid : gid
}

export function terrainFamilyKey(gid: number, firstGid: number, table: BlendTable | null): string {
  if (!table || gid <= 0) return `gid:${gid}`
  const { colors, tileIdToOwn } = wangLookup(table)
  const idx = tileIdToOwn.get(gid - firstGid)
  if (idx === undefined) return `gid:${gid}`
  const name = colors[idx]
  return `fam:${TERRAIN_FAMILY[name] ?? name}`
}

export type BrushShape = string

export interface BrushOptions {
  /** Any registered `BrushShapeDef` id (e.g. 'circle', 'square', 'diamond', 'organic', 'ring', or custom runtime brush). */
  shape?: BrushShape
  /** 0 = hard edge, 1 = full gradient drop-off from center to perimeter */
  falloff?: number
  /** 0..1 overall scatter density (1 = solid fill, <1 = noise/scatter) */
  density?: number
  seed?: number
}

/**
 * The tiles (`tileNumber`) of `area` touched by a Bresenham line from `(c0, r0)` to `(c1, r1)`
 * stamped with any registered `BrushShapeDef` from `brushShapeRegistry`.
 */
export function lineBrushTiles(c0: number, r0: number, c1: number, r1: number, brushSize: number, area: TileArea, options?: BrushOptions): number[] {
  const out = new Set<number>()
  const shapeDef = brushShapeOf(options?.shape ?? 'circle')
  const sampleOpts = {
    falloff: Math.max(0, Math.min(1, options?.falloff ?? 0)),
    density: Math.max(0.05, Math.min(1, options?.density ?? 1)),
    seed: options?.seed ?? 1337
  }
  const offset = Math.floor(brushSize / 2)

  const stamp = (cx: number, cy: number) => {
    if (shapeDef) {
      shapeDef.sampleInto(out, cx, cy, brushSize, area, sampleOpts)
      return
    }
    for (const tile of rectTiles(cx - offset, cy - offset, cx - offset + brushSize - 1, cy - offset + brushSize - 1, area)) out.add(tile)
  }

  let x = c0
  let y = r0
  const dx = Math.abs(c1 - c0)
  const dy = Math.abs(r1 - r0)
  const sx = c0 < c1 ? 1 : -1
  const sy = r0 < r1 ? 1 : -1
  let err = dx - dy

  let guard = (dx + dy + 2) * 2
  while (guard-- > 0) {
    stamp(x, y)
    if (x === c1 && y === r1) break
    const e2 = 2 * err
    if (e2 > -dy) {
      err -= dy
      x += sx
    }
    if (e2 < dx) {
      err += dx
      y += sy
    }
  }

  return Array.from(out)
}

/** The tiles (`tileNumber`) of `area` covered by a stamp's mask (`1` = filled) centred at `(centerCol, centerRow)`. */
export function stampTiles(mask: Uint8Array, stampW: number, stampH: number, centerCol: number, centerRow: number, area: TileArea): number[] {
  const out: number[] = []
  const ox = centerCol - Math.floor(stampW / 2)
  const oy = centerRow - Math.floor(stampH / 2)
  for (let sy = 0; sy < stampH; sy++) {
    const srcRow = sy * stampW
    for (let sx = 0; sx < stampW; sx++) {
      if (mask[srcRow + sx] && areaHolds(area, ox + sx, oy + sy)) out.push(tileNumber(ox + sx, oy + sy))
    }
  }
  return out
}

/** The tiles two corner tiles span (either way round, both included). */
export const cornersArea = (c0: number, r0: number, c1: number, r1: number): TileArea => ({
  column: Math.min(c0, c1),
  row: Math.min(r0, r1),
  columns: Math.abs(c1 - c0) + 1,
  rows: Math.abs(r1 - r0) + 1
})

/** The tiles (`tileNumber`) of `area` inside the inclusive rectangle from `(c0, r0)` to `(c1, r1)`. */
export function rectTiles(c0: number, r0: number, c1: number, r1: number, area: TileArea): number[] {
  const rect = areaShared(cornersArea(c0, r0, c1, r1), area)
  const out: number[] = []
  if (!rect) return out
  for (let r = rect.row; r < rect.row + rect.rows; r++) {
    for (let c = rect.column; c < rect.column + rect.columns; c++) out.push(tileNumber(c, r))
  }
  return out
}

/**
 * The tiles (`tileNumber`) of one connected patch of a layer from `(startCol, startRow)`, 4-connected, inside `area`.
 * With a blend table, the whole terrain family (a whole ocean, beach or meadow). It holds only the tiles it fills.
 */
export function floodTiles(
  layer: TileGrid,
  area: TileArea,
  startCol: number,
  startRow: number,
  firstGid: number,
  table: BlendTable | null,
  /** Whether a tile is loaded (a map held a chunk at a time): the fill stops at tiles that aren't. */
  loaded: (column: number, row: number) => boolean = () => true
): number[] {
  return terrainFlood(() => layer, area, startCol, startRow, firstGid, table, loaded)?.tiles ?? []
}

/**
 * The flood of one connected patch of a layer from `(startCol, startRow)` (see `floodTiles`), to go on with
 * as more chunks are read (`TileFlood.grow`; `layer` gives the layer as it is now, with the chunks read since); null when
 * the start is outside `area` or can't be read.
 */
export function terrainFlood(layer: () => TileGrid, area: TileArea, startCol: number, startRow: number, firstGid: number, table: BlendTable | null, loaded: (column: number, row: number) => boolean): TileFlood | null {
  if (!areaHolds(area, startCol, startRow) || !loaded(startCol, startRow)) return null
  const seedKey = terrainFamilyKey(tileAt(layer(), startCol, startRow), firstGid, table)
  return new TileFlood(area, startCol, startRow, (c, r) => terrainFamilyKey(tileAt(layer(), c, r), firstGid, table) === seedKey, loaded)
}

/**
 * How many tiles past the painted ones `applyWangPaint` reads and rewrites: with a blend table, the coast ring and the
 * re-blended corners beyond it; none without.
 */
export function wangReach(table: BlendTable | null): number {
  return table ? 2 : 0
}

export interface TerrainMixStop {
  gid: number
  share: number
}

/** Deterministically rolls one terrain GID at `(col, row)` from a weighted mix. */
export function rollTerrainMixGid(mix: readonly TerrainMixStop[], col: number, row: number, seed = 1337): number {
  if (mix.length === 0) return 0
  if (mix.length === 1) return mix[0]!.gid
  let total = 0
  for (const m of mix) total += Math.max(0.01, m.share)
  if (total <= 0) return mix[0]!.gid
  const roll = ((fastHash(col, row, seed + 7919) % 100000) / 100000) * total
  let acc = 0
  for (const m of mix) {
    acc += Math.max(0.01, m.share)
    if (roll < acc) return m.gid
  }
  return mix[mix.length - 1]!.gid
}

/**
 * A tile layer with `tiles` (`tileNumber`) painted inside `area` (its map's, or that grown to hold them), blended with the
 * tileset picture's blend `table` when given: besides the painted tiles, only tiles that are there already change, never
 * empty ground. Only the chunks it paints change. Collision is not touched: each tile's collision comes from its
 * tileset, and painted collision overrides it.
 */
export function applyWangPaint<L extends TileGrid>(opts: {
  layer: L
  area: TileArea
  firstGid: number
  tiles: readonly number[]
  paintGid: number
  paintMix?: readonly TerrainMixStop[]
  seed?: number
  table: BlendTable | null
  islandCollar?: boolean
}): L {
  const { layer, area, firstGid, tiles, paintGid, paintMix, seed = 1337, table, islandCollar = true } = opts
  if (!tiles.length) return layer
  const writer = new TileWriter(layer, area)
  const useMix = paintGid > 0 && Boolean(paintMix && paintMix.length > 1)
  const gidFor = (c: number, r: number): number => (useMix && paintMix ? rollTerrainMixGid(paintMix, c, r, seed) : paintGid)
  const targetTerrain = table && paintGid > 0 ? terrainIndexOfGid(table, paintGid, firstGid) : -1
  const mixHasWang =
    Boolean(table) &&
    paintGid > 0 &&
    (useMix && paintMix ? paintMix.some((m) => terrainIndexOfGid(table!, m.gid, firstGid) >= 0) : targetTerrain >= 0)

  // Non-Wang or Erase mode: direct fast stamp (supporting multi-tile weighted mixes even without Wang tables)
  if (!table || !mixHasWang) {
    for (const tile of tiles) {
      const [c, r] = tileOf(tile)
      writer.set(c, r, gidFor(c, r))
    }
    return writer.done(layer)
  }

  const lookup = wangLookup(table)
  const fallbackTerrain =
    targetTerrain >= 0
      ? targetTerrain
      : terrainIndexOfGid(
          table,
          paintMix?.find((m) => terrainIndexOfGid(table, m.gid, firstGid) >= 0)?.gid ?? paintGid,
          firstGid
        )
  const paintedMap = new Map<number, number>()
  for (const tile of tiles) {
    const [c, r] = tileOf(tile)
    const rolledTerrain = terrainIndexOfGid(table, gidFor(c, r), firstGid)
    paintedMap.set(tile, rolledTerrain >= 0 ? rolledTerrain : fallbackTerrain)
  }

  // Bridge non-blending neighbours (such as painted land meeting water, or any two terrains without a direct
  // Wangset transition tile): prefer the tileset's explicit coast when applicable, else use the table's own
  // go-between terrain (matching `WangResolver.js`'s `goBetweenTerrains`).
  const coast = table.coast
  if (islandCollar) {
    for (const tile of tiles) {
      const tileTerrain = paintedMap.get(tile) ?? fallbackTerrain
      const [c, r] = tileOf(tile)
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dc === 0 && dr === 0) continue
          const nc = c + dc
          const nr = r + dr
          if (!areaHolds(area, nc, nr)) continue
          const near = tileNumber(nc, nr)
          if (paintedMap.has(near)) continue
          const existing = terrainIndexOfGid(table, tileAt(layer, nc, nr), firstGid)
          if (existing < 0 || existing === tileTerrain) continue
          if (!lookup.partners.get(tileTerrain)?.has(existing)) {
            const canCoast =
              coast &&
              tileTerrain !== coast.terrain &&
              !coast.against.includes(tileTerrain) &&
              coast.against.includes(existing) &&
              lookup.partners.get(tileTerrain)?.has(coast.terrain) &&
              lookup.partners.get(coast.terrain)?.has(existing)
            if (canCoast) {
              paintedMap.set(near, coast.terrain)
            } else {
              const bridge = goBetweenFor(lookup, tileTerrain, existing)
              if (bridge >= 0) paintedMap.set(near, bridge)
            }
          }
        }
      }
    }
  }

  // Every tile (x, y) uses corners from (x-1,y-1), (x,y-1), (x-1,y), (x,y).
  // So mutating (cx, cy) requires recomputing (cx, cy), (cx+1, cy), (cx, cy+1), and (cx+1, cy+1).
  const dirtyCells = new Set<number>()
  for (const tile of paintedMap.keys()) {
    const [c, r] = tileOf(tile)
    for (const next of rectTiles(c, r, c + 1, r + 1, area)) dirtyCells.add(next)
  }

  const terrainAt = (c: number, r: number): number => {
    const cc = Math.max(area.column, Math.min(area.column + area.columns - 1, c))
    const rr = Math.max(area.row, Math.min(area.row + area.rows - 1, r))
    const painted = paintedMap.get(tileNumber(cc, rr))
    if (painted !== undefined) return painted
    const existing = terrainIndexOfGid(table, tileAt(layer, cc, rr), firstGid)
    return existing >= 0 ? existing : fallbackTerrain
  }

  for (const tile of dirtyCells) {
    const [c, r] = tileOf(tile)
    // Empty ground beside the paint has nothing to blend: it stays empty.
    if (!paintedMap.has(tile) && tileAt(layer, c, r) <= 0) continue
    const own = terrainAt(c, r)
    const tl = terrainAt(c - 1, r - 1)
    const tr = terrainAt(c, r - 1)
    const bl = terrainAt(c - 1, r)
    const tileId = pickWangTileId(lookup, tl, tr, bl, own, c, r)
    writer.set(c, r, tileId < 0 ? 0 : tileId + firstGid)
  }
  return writer.done(layer)
}

import { WANG_TERRAIN_DATA } from 'agent_map_gen/terrainWangData.js'
import { brushShapeOf } from '@shared/extensions/brushes'
import { resolveTilesetHandler } from '@shared/extensions/tilesets'

/**
 * Terrain color indices in `WANG_TERRAIN_DATA.colors` that block walking (open water / deep water / lava).
 */
const BLOCKING_TERRAIN_NAMES = new Set([
  'Water_Sea',
  'Water',
  'Water_Deep',
  'Lava',
  'Water_Lava'
])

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
  /** Maps any 0-based Wang tileId to its bottom-right (`own`) terrain color index. */
  tileIdToOwn: Map<number, number>
  /** Blocking terrain color indices (Water_Sea, Water, Water_Deep, Lava). */
  blockingIndices: Set<number>
}

let cachedLookup: WangLookup | null = null

function getWangLookup(): WangLookup {
  if (cachedLookup) return cachedLookup
  const { colors, byCorners, solid } = WANG_TERRAIN_DATA
  const tileIdToOwn = new Map<number, number>()

  // First pass: map all solid fills cleanly
  for (const [idxStr, ids] of Object.entries(solid)) {
    const idx = Number(idxStr)
    if (!Number.isFinite(idx)) continue
    for (const tid of ids) tileIdToOwn.set(tid, idx)
  }

  // Second pass: map every transition tile to its `br` (index 3) own terrain color
  for (const [cornerKey, ids] of Object.entries(byCorners)) {
    const parts = cornerKey.split(',')
    if (parts.length !== 4) continue
    const br = Number(parts[3])
    if (!Number.isFinite(br)) continue
    for (const tid of ids) {
      if (!tileIdToOwn.has(tid)) tileIdToOwn.set(tid, br)
    }
  }

  const blockingIndices = new Set<number>()
  colors.forEach((name, idx) => {
    if (BLOCKING_TERRAIN_NAMES.has(name)) blockingIndices.add(idx)
  })

  cachedLookup = { colors, byCorners, solid, tileIdToOwn, blockingIndices }
  return cachedLookup
}

function fastHash(x: number, y: number, seed = 1337): number {
  let h = (seed ^ (x * 374761393) ^ (y * 668265263)) >>> 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return (h ^ (h >>> 16)) >>> 0
}

/**
 * Picks the exact Wang transition tile ID (0-based before `firstGid`) for 4 terrain corners `[tl, tr, bl, br]`
 * using the exact subset fallback strategy from `agent_map_gen/WangResolver.js`.
 */
function pickWangTileId(tl: number, tr: number, bl: number, br: number, x: number, y: number): number {
  const { byCorners, solid } = getWangLookup()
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
  return 0
}

export function isWangTileset(tilesetCount: number, tilesetName = ''): boolean {
  const handler = resolveTilesetHandler({ count: tilesetCount, name: tilesetName })
  if (handler) return handler.supportsAutoTile
  return tilesetCount >= 15000 || tilesetName.toLowerCase().includes('terrain')
}

export function terrainIndexOfGid(gid: number, firstGid: number): number {
  if (gid <= 0) return -1
  const tid = gid - firstGid
  return getWangLookup().tileIdToOwn.get(tid) ?? -1
}

export function canonicalSolidGidForGid(gid: number, firstGid: number): number {
  const idx = terrainIndexOfGid(gid, firstGid)
  if (idx < 0) return gid
  const solids = getWangLookup().solid[String(idx)]
  return solids && solids.length > 0 ? solids[0] + firstGid : gid
}

function terrainFamilyKey(gid: number, firstGid: number, useWang: boolean): string {
  if (!useWang || gid <= 0) return `gid:${gid}`
  const { colors, tileIdToOwn } = getWangLookup()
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
 * Computes all tile indices touched by a Bresenham line from `(c0, r0)` to `(c1, r1)`
 * stamped with any registered `BrushShapeDef` from `brushShapeRegistry`.
 */
export function computeLineBrushIndices(
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  brushSize: number,
  columns: number,
  rows: number,
  options?: BrushOptions
): number[] {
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
      shapeDef.sampleInto(out, cx, cy, brushSize, columns, rows, sampleOpts)
      return
    }
    for (let dy = 0; dy < brushSize; dy++) {
      const r = cy - offset + dy
      if (r < 0 || r >= rows) continue
      const rowBase = r * columns
      for (let dx = 0; dx < brushSize; dx++) {
        const c = cx - offset + dx
        if (c >= 0 && c < columns) out.add(rowBase + c)
      }
    }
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

/**
 * Computes all map tile indices covered by placing a procedural stamp mask (`1` = filled)
 * centered at `(centerCol, centerRow)`.
 */
export function computeStampIndices(
  mask: Uint8Array,
  stampW: number,
  stampH: number,
  centerCol: number,
  centerRow: number,
  columns: number,
  rows: number
): number[] {
  const out: number[] = []
  const ox = centerCol - Math.floor(stampW / 2)
  const oy = centerRow - Math.floor(stampH / 2)
  for (let sy = 0; sy < stampH; sy++) {
    const r = oy + sy
    if (r < 0 || r >= rows) continue
    const srcRow = sy * stampW
    const dstRow = r * columns
    for (let sx = 0; sx < stampW; sx++) {
      if (!mask[srcRow + sx]) continue
      const c = ox + sx
      if (c < 0 || c >= columns) continue
      out.push(dstRow + c)
    }
  }
  return out
}

/**
 * Computes all tile indices inside the inclusive rectangle from `(c0, r0)` to `(c1, r1)`.
 */
export function computeRectIndices(
  c0: number,
  r0: number,
  c1: number,
  r1: number,
  columns: number,
  rows: number
): number[] {
  const minC = Math.max(0, Math.min(c0, c1))
  const maxC = Math.min(columns - 1, Math.max(c0, c1))
  const minR = Math.max(0, Math.min(r0, r1))
  const maxR = Math.min(rows - 1, Math.max(r0, r1))
  if (minC > maxC || minR > maxR) return []

  const out: number[] = []
  for (let r = minR; r <= maxR; r++) {
    const rowBase = r * columns
    for (let c = minC; c <= maxC; c++) {
      out.push(rowBase + c)
    }
  }
  return out
}

/**
 * Ultra-fast typed-array BFS flood fill starting at `(startCol, startRow)`.
 * In Wang mode, fills the entire contiguous terrain family (e.g. a whole ocean, beach, or meadow).
 */
export function computeFloodFillIndices(
  tiles: number[],
  columns: number,
  rows: number,
  startCol: number,
  startRow: number,
  firstGid: number,
  useWang: boolean
): number[] {
  if (startCol < 0 || startRow < 0 || startCol >= columns || startRow >= rows) return []
  const total = columns * rows
  const startIdx = startRow * columns + startCol
  const seedKey = terrainFamilyKey(tiles[startIdx] ?? 0, firstGid, useWang)

  const visited = new Uint8Array(total)
  const queue = new Int32Array(total)
  const result: number[] = []
  let head = 0
  let tail = 0

  visited[startIdx] = 1
  queue[tail++] = startIdx

  while (head < tail) {
    const idx = queue[head++]
    result.push(idx)
    const c = idx % columns
    const r = (idx - c) / columns

    // 4-connected neighbors
    if (c > 0) {
      const n = idx - 1
      if (!visited[n] && terrainFamilyKey(tiles[n] ?? 0, firstGid, useWang) === seedKey) {
        visited[n] = 1
        queue[tail++] = n
      }
    }
    if (c + 1 < columns) {
      const n = idx + 1
      if (!visited[n] && terrainFamilyKey(tiles[n] ?? 0, firstGid, useWang) === seedKey) {
        visited[n] = 1
        queue[tail++] = n
      }
    }
    if (r > 0) {
      const n = idx - columns
      if (!visited[n] && terrainFamilyKey(tiles[n] ?? 0, firstGid, useWang) === seedKey) {
        visited[n] = 1
        queue[tail++] = n
      }
    }
    if (r + 1 < rows) {
      const n = idx + columns
      if (!visited[n] && terrainFamilyKey(tiles[n] ?? 0, firstGid, useWang) === seedKey) {
        visited[n] = 1
        queue[tail++] = n
      }
    }
  }

  return result
}

export const TILE_CHUNK_SIZE = 16

const dirtyChunksByTiles = new WeakMap<number[], Set<string>>()

export function tagDirtyTileChunks(tiles: number[], dirtyIndices: Iterable<number>, columns: number): void {
  const chunks = new Set<string>()
  for (const idx of dirtyIndices) {
    const c = idx % columns
    const r = (idx - c) / columns
    chunks.add(`${Math.floor(c / TILE_CHUNK_SIZE)}_${Math.floor(r / TILE_CHUNK_SIZE)}`)
  }
  dirtyChunksByTiles.set(tiles, chunks)
}

export function getDirtyTileChunks(tiles: number[]): Set<string> | undefined {
  return dirtyChunksByTiles.get(tiles)
}

/**
 * Applies a set of painted tile indices onto `tiles` with full real-time Wangset corner blending
 * (and optional automatic synchronization of the matching Collision layer!).
 */
export function applyWangPaint(opts: {
  tiles: number[]
  columns: number
  rows: number
  firstGid: number
  indices: number[]
  paintGid: number
  useWang: boolean
  islandCollar?: boolean
  forceWalkable?: boolean
  collisionTiles?: number[] | null
}): { tiles: number[]; collisionTiles?: number[] } {
  const { tiles, columns, rows, firstGid, indices, paintGid, useWang, islandCollar = true, forceWalkable = false, collisionTiles } = opts
  if (!indices.length) {
    return { tiles, ...(collisionTiles ? { collisionTiles } : {}) }
  }

  const nextTiles = tiles.slice()
  const nextCollision = collisionTiles ? collisionTiles.slice() : undefined
  const targetTerrain = useWang && paintGid > 0 ? terrainIndexOfGid(paintGid, firstGid) : -1

  // Non-Wang or Erase mode: direct fast stamp
  if (!useWang || targetTerrain < 0) {
    for (const idx of indices) {
      nextTiles[idx] = paintGid
      if (nextCollision) {
        nextCollision[idx] = forceWalkable ? 0 : (paintGid === 1 || paintGid === 2 || paintGid === 9 ? 1 : 0)
      }
    }
    tagDirtyTileChunks(nextTiles, indices, columns)
    if (nextCollision) tagDirtyTileChunks(nextCollision, indices, columns)
    return { tiles: nextTiles, ...(nextCollision ? { collisionTiles: nextCollision } : {}) }
  }

  const { colors, byCorners, blockingIndices } = getWangLookup()
  const isBlocking = blockingIndices.has(targetTerrain)
  const paintedMap = new Map<number, number>()
  for (const idx of indices) paintedMap.set(idx, targetTerrain)

  // Singular Island Auto-Collar:
  // When painting non-water land onto blocking water (e.g. Grass onto Water_Sea), if the Wang tileset has
  // no direct transition between `targetTerrain` and the surrounding water, wrap a 1-tile Coastal Sand collar
  // on adjacent water tiles so small/singular islands render with crisp natural coastlines.
  const sandIdx = colors.indexOf('Sand')
  if (islandCollar && !isBlocking && sandIdx >= 0 && targetTerrain !== sandIdx) {
    for (const idx of indices) {
      const c = idx % columns
      const r = (idx - c) / columns
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dc === 0 && dr === 0) continue
          const nc = c + dc
          const nr = r + dr
          if (nc < 0 || nr < 0 || nc >= columns || nr >= rows) continue
          const nIdx = nr * columns + nc
          if (paintedMap.has(nIdx)) continue
          const existing = terrainIndexOfGid(tiles[nIdx] ?? 0, firstGid)
          if (existing >= 0 && blockingIndices.has(existing)) {
            const directKey = `${existing},${existing},${existing},${targetTerrain}`
            if (!byCorners[directKey]?.length) {
              paintedMap.set(nIdx, sandIdx)
            }
          }
        }
      }
    }
  }

  // Every tile (x, y) uses corners from (x-1,y-1), (x,y-1), (x-1,y), (x,y).
  // So mutating (cx, cy) requires recomputing (cx, cy), (cx+1, cy), (cx, cy+1), and (cx+1, cy+1).
  const dirtyCells = new Set<number>()
  for (const [idx, terr] of paintedMap.entries()) {
    const c = idx % columns
    const r = (idx - c) / columns
    dirtyCells.add(idx)
    if (c + 1 < columns) dirtyCells.add(idx + 1)
    if (r + 1 < rows) dirtyCells.add(idx + columns)
    if (c + 1 < columns && r + 1 < rows) dirtyCells.add(idx + columns + 1)

    if (nextCollision) {
      nextCollision[idx] = forceWalkable ? 0 : blockingIndices.has(terr) ? 1 : 0
    }
  }

  const terrainAt = (c: number, r: number): number => {
    const cc = Math.max(0, Math.min(columns - 1, c))
    const rr = Math.max(0, Math.min(rows - 1, r))
    const idx = rr * columns + cc
    const painted = paintedMap.get(idx)
    if (painted !== undefined) return painted
    const existing = terrainIndexOfGid(tiles[idx] ?? 0, firstGid)
    return existing >= 0 ? existing : targetTerrain
  }

  for (const idx of dirtyCells) {
    const c = idx % columns
    const r = (idx - c) / columns
    const own = terrainAt(c, r)
    const tl = terrainAt(c - 1, r - 1)
    const tr = terrainAt(c, r - 1)
    const bl = terrainAt(c - 1, r)
    const tileId = pickWangTileId(tl, tr, bl, own, c, r)
    nextTiles[idx] = tileId + firstGid
  }

  tagDirtyTileChunks(nextTiles, dirtyCells, columns)
  if (nextCollision) tagDirtyTileChunks(nextCollision, paintedMap.keys(), columns)
  return { tiles: nextTiles, ...(nextCollision ? { collisionTiles: nextCollision } : {}) }
}

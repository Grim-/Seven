import type { MapData, MapLayer, TileLayerData } from '../maps'
import type { Point } from '../shapes'

export type TerrainDomain = 'land' | 'water'

export interface MapTerrainMask {
  cols: number
  rows: number
  tileW: number
  tileH: number
  /** `0` = land, `1` = water */
  grid: Uint8Array
  landCount: number
  waterCount: number
}

/**
 * Pure water tile IDs (0-based before `firstGid`) from `agent_map_gen`'s bundled Wang terrain tileset:
 * Water, Water_Deep, Water_Green, Water_Purple, Water_Shallows_Dirt, Water_Shallows_Sand, Water_Sea, Water_Bog.
 */
const WANG_WATER_TILE_IDS = new Set<number>([
  // Solid water variants
  28, 15689, 15690, 15691, // Water
  29, 15692, 15693, 15694, // Water_Deep
  30, 15699, 15700, 15701, // Water_Green
  31, 15696, 15697, 15698, // Water_Purple
  32, 15686, 15687, 15688, // Water_Shallows_Dirt
  33, 15705, 15706, 15707, // Water_Shallows_Sand
  15748, 17443, 17444, 17445, // Water_Sea
  19220, 20915, 20916, 20917 // Water_Bog
])

/** Dungeon rock wall / floor IDs (0-based before `firstGid`) so dungeon walls are never mistaken for ocean. */
const WANG_DUNGEON_TILE_IDS = new Set<number>([
  15653, 15646,
  13264, 13256, 13254, 13216, 13214, 13206, 13204,
  13024, 13022, 13014, 13012, 12978, 12976, 12970
])

function collectTileLayers(layers: MapLayer[]): TileLayerData[] {
  const out: TileLayerData[] = []
  for (const l of layers) {
    if (l.kind === 'tiles') out.push(l)
    else if (l.kind === 'group') out.push(...collectTileLayers(l.layers))
  }
  return out
}

function isCollisionLayer(layer: TileLayerData): boolean {
  return layer.name.toLowerCase().includes('collision')
}

/**
 * Classifies every tile of `map` into `'land'` (`0`) or `'water'` (`1`).
 * Works seamlessly for:
 * - Procedurally generated Overworld maps (`agent_map_gen` Wang tiles + collision water mask)
 * - Manually painted tile maps (`STANDARD_TILES` GID 1 Deep Ocean / GID 2 Shallow Water)
 * - Dungeon maps (returns all-land so rooms/corridors aren't mistaken for ocean)
 * - Pure image-only maps without tile layers (returns `null`).
 */
export function classifyMapTerrain(map: MapData | null | undefined): MapTerrainMask | null {
  if (!map) return null
  const tileLayers = collectTileLayers(map.layers)
  if (!tileLayers.length) return null

  const groundLayer =
    tileLayers.find((l) => !isCollisionLayer(l) && l.visible) ??
    tileLayers.find((l) => !isCollisionLayer(l)) ??
    null
  if (!groundLayer || groundLayer.columns <= 0 || groundLayer.rows <= 0) return null

  const collisionLayer =
    tileLayers.find(
      (l) => isCollisionLayer(l) && l.columns === groundLayer.columns && l.rows === groundLayer.rows
    ) ?? null

  const cols = groundLayer.columns
  const rows = groundLayer.rows
  const tileW = Math.max(1, map.tile.w || 32)
  const tileH = Math.max(1, map.tile.h || 32)
  const firstGid = map.tilesets[0]?.first ?? 1
  const total = cols * rows
  const grid = new Uint8Array(total)

  // Inspect ground tile distribution to tell Wang overworld vs dungeon vs simple palette maps
  let maxGid = 0
  let wangWaterHits = 0
  let dungeonHits = 0
  for (let i = 0; i < total; i++) {
    const gid = groundLayer.tiles[i] ?? 0
    if (gid > maxGid) maxGid = gid
    if (gid > 0) {
      const tid = gid - firstGid
      if (WANG_WATER_TILE_IDS.has(tid)) wangWaterHits++
      if (WANG_DUNGEON_TILE_IDS.has(tid)) dungeonHits++
    }
  }

  const isSimplePalette = maxGid > 0 && maxGid <= 32
  const isDungeon = dungeonHits > wangWaterHits * 4 && wangWaterHits === 0
  const useCollisionAsWater = Boolean(collisionLayer) && !isDungeon && (wangWaterHits > 0 || !isSimplePalette)

  let landCount = 0
  let waterCount = 0

  for (let i = 0; i < total; i++) {
    const gid = groundLayer.tiles[i] ?? 0
    let isWater = false

    if (isSimplePalette) {
      isWater = gid === 1 || gid === 2
    } else if (!isDungeon) {
      const tid = gid > 0 ? gid - firstGid : -1
      const solidWater = tid >= 0 && WANG_WATER_TILE_IDS.has(tid)
      const colBlocked = useCollisionAsWater && (collisionLayer?.tiles[i] ?? 0) > 0
      isWater = solidWater || colBlocked
    }

    if (isWater) {
      grid[i] = 1
      waterCount++
    } else {
      grid[i] = 0
      landCount++
    }
  }

  return { cols, rows, tileW, tileH, grid, landCount, waterCount }
}

/**
 * Returns whether `pt` (in map pixel coordinates) lies on `'land'` or `'water'`.
 */
export function terrainDomainAt(mask: MapTerrainMask | null, pt: Point): TerrainDomain {
  if (!mask || mask.waterCount === 0 || mask.landCount === 0) return 'land'
  const c = Math.max(0, Math.min(mask.cols - 1, Math.floor(pt.x / mask.tileW)))
  const r = Math.max(0, Math.min(mask.rows - 1, Math.floor(pt.y / mask.tileH)))
  return mask.grid[r * mask.cols + c] === 1 ? 'water' : 'land'
}

/**
 * Traces exact pixel-accurate closed SVG subpaths (`fillRule="evenodd"`) for all tiles
 * matching `domain` (`'land'` or `'water'`). Merges collinear segments along straight coastlines
 * so SVG rendering stays fast and crisp at 60 FPS.
 */
export function traceTerrainDomainPath(mask: MapTerrainMask, domain: TerrainDomain): string {
  const target = domain === 'water' ? 1 : 0
  const { cols, rows, tileW, tileH, grid } = mask

  const matches = (c: number, r: number): boolean => {
    if (c < 0 || r < 0 || c >= cols || r >= rows) return false
    return grid[r * cols + c] === target
  }

  // Directed boundary edges keyed by start vertex index `y * stride + x`
  const stride = cols + 1
  const outgoing = new Map<number, number[]>()
  const addEdge = (x1: number, y1: number, x2: number, y2: number) => {
    const k = y1 * stride + x1
    const v = y2 * stride + x2
    const list = outgoing.get(k)
    if (list) list.push(v)
    else outgoing.set(k, [v])
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r * cols + c] !== target) continue
      // Clockwise around each matching tile so outer borders wind CW and holes wind CCW
      if (!matches(c, r - 1)) addEdge(c, r, c + 1, r) // top
      if (!matches(c + 1, r)) addEdge(c + 1, r, c + 1, r + 1) // right
      if (!matches(c, r + 1)) addEdge(c + 1, r + 1, c, r + 1) // bottom
      if (!matches(c - 1, r)) addEdge(c, r + 1, c, r) // left
    }
  }

  const paths: string[] = []

  // Pop and trace every closed loop
  for (const [startKey, startList] of outgoing.entries()) {
    while (startList.length > 0) {
      const loop: { x: number; y: number }[] = []
      const sx = startKey % stride
      const sy = Math.floor(startKey / stride)
      loop.push({ x: sx, y: sy })

      let prevX = sx
      let prevY = sy
      let currKey = startList.pop()!

      let safety = 0
      const maxSteps = (cols + 1) * (rows + 1) * 4
      while (currKey !== startKey && safety < maxSteps) {
        safety++
        const cx = currKey % stride
        const cy = Math.floor(currKey / stride)
        loop.push({ x: cx, y: cy })

        const nextList = outgoing.get(currKey)
        if (!nextList || nextList.length === 0) break

        let pickedIdx = nextList.length - 1
        if (nextList.length > 1) {
          // Resolve saddle vertex (two diagonally touching tiles) by preferring a right turn
          const dx = cx - prevX
          const dy = cy - prevY
          for (let i = 0; i < nextList.length; i++) {
            const nx = nextList[i] % stride
            const ny = Math.floor(nextList[i] / stride)
            const ndx = nx - cx
            const ndy = ny - cy
            // Right turn in screen coords (y down): cross(d, nd) > 0
            if (dx * ndy - dy * ndx > 0) {
              pickedIdx = i
              break
            }
          }
        }
        const [nextKey] = nextList.splice(pickedIdx, 1)
        prevX = cx
        prevY = cy
        currKey = nextKey
      }

      if (loop.length < 3) continue

      // Simplify collinear points along straight runs
      const simplified: { x: number; y: number }[] = []
      const n = loop.length
      for (let i = 0; i < n; i++) {
        const prev = loop[(i - 1 + n) % n]
        const cur = loop[i]
        const next = loop[(i + 1) % n]
        const collinear =
          (prev.x === cur.x && cur.x === next.x) ||
          (prev.y === cur.y && cur.y === next.y)
        if (!collinear) simplified.push(cur)
      }

      if (simplified.length < 3) continue
      const first = simplified[0]
      let d = `M${first.x * tileW} ${first.y * tileH}`
      for (let i = 1; i < simplified.length; i++) {
        d += `L${simplified[i].x * tileW} ${simplified[i].y * tileH}`
      }
      d += 'Z'
      paths.push(d)
    }
  }

  return paths.join(' ')
}

/**
 * Picks `count` well-spaced seed points strictly inside tiles belonging to `domain` (`'land'` or `'water'`).
 * Prefers interior tiles away from shorelines and spreads seeds via deterministic farthest-point sampling.
 */
export function sampleDomainSeedPoints(
  mask: MapTerrainMask,
  domain: TerrainDomain,
  count: number,
  fixedPoints: Point[] = []
): Point[] {
  if (count <= 0) return []
  const target = domain === 'water' ? 1 : 0
  const { cols, rows, tileW, tileH, grid } = mask

  const isTarget = (c: number, r: number) =>
    c >= 0 && r >= 0 && c < cols && r < rows && grid[r * cols + c] === target

  const interior: Point[] = []
  const allDomain: Point[] = []

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r * cols + c] !== target) continue
      const pt = { x: Math.round((c + 0.5) * tileW), y: Math.round((r + 0.5) * tileH) }
      allDomain.push(pt)
      if (isTarget(c - 1, r) && isTarget(c + 1, r) && isTarget(c, r - 1) && isTarget(c, r + 1)) {
        interior.push(pt)
      }
    }
  }

  const pool = interior.length >= count ? interior : allDomain
  if (!pool.length) return []

  // Subsample very large pools deterministically so farthest-point sampling stays sub-millisecond
  const stride = Math.max(1, Math.floor(pool.length / 600))
  const candidates = stride === 1 ? pool : pool.filter((_, idx) => idx % stride === 0)

  const chosen: Point[] = []
  const anchors: Point[] = [...fixedPoints]

  // If no anchors yet, pick the point closest to the centroid of the domain
  if (anchors.length === 0) {
    let sx = 0
    let sy = 0
    for (const p of candidates) {
      sx += p.x
      sy += p.y
    }
    const cx = sx / candidates.length
    const cy = sy / candidates.length
    let best = candidates[0]
    let bestDist = Infinity
    for (const p of candidates) {
      const d = (p.x - cx) ** 2 + (p.y - cy) ** 2
      if (d < bestDist) {
        bestDist = d
        best = p
      }
    }
    chosen.push(best)
    anchors.push(best)
  }

  while (chosen.length < count) {
    let farthest = candidates[0]
    let bestMinDist = -1
    for (const p of candidates) {
      let minDist = Infinity
      for (const a of anchors) {
        const d = (p.x - a.x) ** 2 + (p.y - a.y) ** 2
        if (d < minDist) minDist = d
      }
      if (minDist > bestMinDist) {
        bestMinDist = minDist
        farthest = p
      }
    }
    chosen.push(farthest)
    anchors.push(farthest)
  }

  return chosen
}

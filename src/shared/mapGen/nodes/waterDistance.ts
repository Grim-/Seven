import { cutField, sharedArea, type AreaInputs, type GridArea } from '@shared/graphTypes'
import { edgeRows, edgeValue, PassGrid, settleEdges, type EdgeRows } from './chunkEdges'
import { keptToMap, passChunksOver } from './passes'

/** Per chunk, the distance to water along its edges: what `distanceOver` needs to work out any chunk. */
export type WaterEdges = Map<string, EdgeRows>

/** A chunk's water cells (1) and dry ones (0), read with `read`. */
export type WaterIn = (read: AreaInputs, area: GridArea) => Promise<Uint8Array>

/**
 * Tile distance (8-neighbour steps) from each cell of a chunk to the nearest water cell: from its own water and the
 * distances along the edges of the chunks around it.
 */
export function distanceOver(water: Uint8Array, area: GridArea, grid: PassGrid, edges: ReadonlyMap<string, EdgeRows>): Float32Array {
  const { columns: w, rows: h } = area
  const dist = new Float32Array(w * h).fill(Infinity)
  // Cells by distance: each bucket the cells first reached at that distance.
  const buckets: number[][] = []
  const reach = (i: number, d: number) => {
    if (!(d < dist[i])) return
    dist[i] = d
    ;(buckets[d] ??= []).push(i)
  }
  for (let i = 0; i < water.length; i++) if (water[i]) reach(i, 0)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) continue
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h) continue
          const past = edgeValue(grid, edges, area.column + x + dx, area.row + y + dy)
          if (past !== undefined && Number.isFinite(past)) reach(y * w + x, past + 1)
        }
      }
    }
  }
  for (let d = 0; d < buckets.length; d++) {
    for (const i of buckets[d] ?? []) {
      if (dist[i] !== d) continue
      const x = i % w
      const y = (i - x) / w
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx
          const ny = y + dy
          if ((dx || dy) && nx >= 0 && ny >= 0 && nx < w && ny < h) reach(ny * w + nx, d + 1)
        }
      }
    }
  }
  return dist
}

/** The distance to water along every chunk's edges over all of the map, settled a chunk at a time. */
export async function gatherWaterEdges(read: AreaInputs, grid: PassGrid, waterIn: WaterIn): Promise<WaterEdges> {
  const edges: WaterEdges = new Map()
  await settleEdges(grid, edges, async (area) => edgeRows(distanceOver(await waterIn(read, area), area, grid, edges), area.columns, area.rows))
  return edges
}

/** The distance to water over an area of the map, from the edges `gatherWaterEdges` settled: each chunk it touches worked out in turn. */
export async function waterDistanceIn(read: AreaInputs, grid: PassGrid, edges: WaterEdges, waterIn: WaterIn, area: GridArea): Promise<Float32Array> {
  const out = new Float32Array(area.columns * area.rows)
  for (const raw of passChunksOver(area)) {
    const chunk = keptToMap(raw, grid.width, grid.height)
    const dist = distanceOver(await waterIn(read, chunk), chunk, grid, edges)
    const shared = sharedArea(chunk, area)
    if (!shared) continue
    const piece = cutField(dist, chunk, shared)
    for (let y = 0; y < shared.rows; y++) out.set(piece.subarray(y * shared.columns, (y + 1) * shared.columns), (shared.row - area.row + y) * area.columns + shared.column - area.column)
  }
  return out
}

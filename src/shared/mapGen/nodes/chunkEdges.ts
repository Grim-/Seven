import { ChunkGrid } from 'agent_map_gen'
import type { GridArea } from '@shared/graphTypes'
import { COLLISION_CHUNK } from '../../mapLayers/chunk'

/**
 * A map's pass chunks, for a pass that settles across chunk borders (a flood, drainage, a distance): each chunk's key,
 * the chunk holding any cell, and the chunks around one.
 */
export class PassGrid extends ChunkGrid {
  constructor(width: number, height: number) {
    super(width, height, COLLISION_CHUNK)
  }

  /** The chunks around a chunk: beside it (`sides`), or also corner to corner. */
  around(area: GridArea, sides = false): GridArea[] {
    const out: GridArea[] = []
    for (const r of [area.row - 1, area.row, area.row + area.rows]) {
      for (const c of [area.column - 1, area.column, area.column + area.columns]) {
        const corner = c !== area.column && r !== area.row
        if ((c === area.column && r === area.row) || (sides && corner) || !this.inside(c, r)) continue
        out.push(this.at(c, r))
      }
    }
    return out
  }
}

/** A chunk's values along its four edges, as the chunks around it read them. */
export interface EdgeRows {
  top: Float64Array
  bottom: Float64Array
  left: Float64Array
  right: Float64Array
}

/** The values of a chunk (`w` × `h`) along its edges. */
export function edgeRows(values: ArrayLike<number>, w: number, h: number): EdgeRows {
  return {
    top: Float64Array.from({ length: w }, (_, x) => values[x]),
    bottom: Float64Array.from({ length: w }, (_, x) => values[(h - 1) * w + x]),
    left: Float64Array.from({ length: h }, (_, y) => values[y * w]),
    right: Float64Array.from({ length: h }, (_, y) => values[y * w + w - 1])
  }
}

/** Edge rows not yet worked out: every value `fill`. */
export function blankEdgeRows(area: GridArea, fill: number): EdgeRows {
  return {
    top: new Float64Array(area.columns).fill(fill),
    bottom: new Float64Array(area.columns).fill(fill),
    left: new Float64Array(area.rows).fill(fill),
    right: new Float64Array(area.rows).fill(fill)
  }
}

const SIDES = ['top', 'bottom', 'left', 'right'] as const

/** Whether two chunks' edge rows hold the same values. */
export function sameEdgeRows(a: EdgeRows | undefined, b: EdgeRows): boolean {
  return !!a && SIDES.every((side) => a[side].length === b[side].length && a[side].every((v, i) => Object.is(v, b[side][i])))
}

/** The value at a map cell on the edge of the chunk holding it, from that chunk's edge rows; none off the map, off every edge, or not worked out. */
export function edgeValue(grid: PassGrid, edges: ReadonlyMap<string, EdgeRows>, column: number, row: number): number | undefined {
  if (!grid.inside(column, row)) return undefined
  const chunk = grid.at(column, row)
  const rows = edges.get(PassGrid.key(chunk))
  if (!rows) return undefined
  const x = column - chunk.column
  const y = row - chunk.row
  if (y === 0) return rows.top[x]
  if (y === chunk.rows - 1) return rows.bottom[x]
  if (x === 0) return rows.left[y]
  if (x === chunk.columns - 1) return rows.right[y]
  return undefined
}

/**
 * Settles a pass across chunk borders: each chunk is worked out (`work`, which reads the chunks around it through what
 * they gave) and gives its edge rows; the chunks around one whose edge rows changed are worked again, until none do.
 */
export async function settleEdges(grid: PassGrid, edges: Map<string, EdgeRows>, work: (area: GridArea) => Promise<EdgeRows | null>, sides = false): Promise<void> {
  const byKey = new Map(grid.all().map((c) => [PassGrid.key(c), c]))
  const waiting = new Set(byKey.keys())
  while (waiting.size) {
    const key = waiting.values().next().value as string
    waiting.delete(key)
    const area = byKey.get(key)!
    const now = await work(area)
    if (!now || sameEdgeRows(edges.get(key), now)) continue
    edges.set(key, now)
    for (const next of grid.around(area, sides)) waiting.add(PassGrid.key(next))
  }
}

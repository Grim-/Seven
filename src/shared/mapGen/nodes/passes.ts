import { ChunkGrid } from 'agent_map_gen'
import { compOver, cutValue, gridOf, grownArea, ioOver, isGrid, numberValue, partOfIo, pasteMap, rederiveTiles, resampleMap, type AreaInputs, type GraphNodeIO, type GraphNodePasses, type GraphNodeResult, type GraphValue, type GridArea, type MapValue } from '@shared/graphTypes'
import { COLLISION_CHUNK } from '../../mapLayers/chunk'

/** The areas a node's passes go over all of the map in: the map's chunks, row by row. */
export const passChunks = (width: number, height: number): GridArea[] => new ChunkGrid(width, height, COLLISION_CHUNK).all()

/** The pass chunks an area of the map touches, row by row. */
export function* passChunksOver(area: GridArea): Generator<GridArea> {
  const c0 = Math.floor(area.column / COLLISION_CHUNK) * COLLISION_CHUNK
  const r0 = Math.floor(area.row / COLLISION_CHUNK) * COLLISION_CHUNK
  for (let row = r0; row < area.row + area.rows; row += COLLISION_CHUNK) {
    for (let column = c0; column < area.column + area.columns; column += COLLISION_CHUNK) yield { column, row, columns: COLLISION_CHUNK, rows: COLLISION_CHUNK }
  }
}

/** A pass chunk kept to the map. */
export const keptToMap = (area: GridArea, width: number, height: number): GridArea => ({
  ...area,
  columns: Math.max(0, Math.min(area.columns, width - area.column)),
  rows: Math.max(0, Math.min(area.rows, height - area.row))
})

/**
 * Each field of a value laid over an area (`width` × `height`), by a key that names it the same over any area: each
 * lane of a number (`lane:0`…; one the same everywhere fills the area), or each continuous channel of a Map (`channel:name`).
 */
export function fieldsOf(value: GraphValue | null, width: number, height: number): Map<string, Float32Array> {
  const out = new Map<string, Float32Array>()
  if (value?.kind === 'number') value.lanes.forEach((c, i) => out.set(`lane:${i}`, isGrid(c) ? c.values : compOver(c, width, height)))
  if (value?.kind === 'map') for (const [name, values] of Object.entries(value.map.channels)) out.set(`channel:${name}`, values)
  return out
}

/** The fields of input `port` over an area, read with `read` (`fieldsOf`). */
export async function fieldsIn(read: AreaInputs, port: string, area: GridArea): Promise<Map<string, Float32Array>> {
  return fieldsOf((await read(area)).input(port), area.columns, area.rows)
}

/** Gathers something per field of input `port` over all of the map, a pass chunk at a time: `add` folds each chunk's field into it. */
export async function gatherFields<S>(io: GraphNodeIO, read: AreaInputs, port: string, start: () => S, add: (kept: S, values: Float32Array, area: GridArea) => void): Promise<Map<string, S>> {
  const kept = new Map<string, S>()
  // Fast path: when running unwindowed over the full grid, `io.input(port)` already holds all cells—avoid slicing thousands of 32×32 chunks.
  if (!io.env.window && io.width === io.extent.width && io.height === io.extent.height) {
    const whole: GridArea = { column: 0, row: 0, columns: io.width, rows: io.height }
    for (const [key, values] of fieldsOf(io.input(port), io.width, io.height)) {
      let one = kept.get(key)
      if (one === undefined) kept.set(key, (one = start()))
      add(one, values, whole)
    }
    return kept
  }
  for (const area of passChunks(io.extent.width, io.extent.height)) {
    for (const [key, values] of await fieldsIn(read, port, area)) {
      let one = kept.get(key)
      if (one === undefined) kept.set(key, (one = start()))
      add(one, values, area)
    }
  }
  return kept
}

/** The low and high of a field over all of the map. */
export interface FieldExtent {
  lo: number
  hi: number
}

/** The low and high of each field of input `port` over all of the map (0..1 for a flat one), a pass chunk at a time. */
export async function gatherExtents(io: GraphNodeIO, read: AreaInputs, port: string): Promise<Map<string, FieldExtent>> {
  const raw = await gatherFields<FieldExtent>(io, read, port, () => ({ lo: Infinity, hi: -Infinity }), (kept, values) => {
    for (const v of values) {
      if (v < kept.lo) kept.lo = v
      if (v > kept.hi) kept.hi = v
    }
  })
  return new Map([...raw].map(([key, e]) => [key, e.hi - e.lo < 1e-9 ? { lo: 0, hi: 1 } : e]))
}

/**
 * Input `port` picked cell by cell from anywhere on the map, over the part `io` works out: `from` holds, per cell of the
 * part, the map cell it takes (row by row over the map; -1 for none: 0, or nothing). Only the pass chunks it takes from
 * are read, one at a time. A Number gives its lanes (one the same everywhere stays so); a Map gives every layer.
 */
export async function pickedCells(io: GraphNodeIO, read: AreaInputs, port: string, from: Int32Array): Promise<GraphValue | null> {
  const { width } = io.extent
  const byChunk = new Map<string, GridArea>()
  for (const cell of from) {
    if (cell < 0) continue
    const c = cell % width
    const r = (cell - c) / width
    const chunk = passChunksOver({ column: c, row: r, columns: 1, rows: 1 }).next().value!
    byChunk.set(`${chunk.column},${chunk.row}`, keptToMap(chunk, width, io.extent.height))
  }
  const localFrom = (chunk: GridArea) =>
    Int32Array.from(from, (cell) => {
      if (cell < 0) return -1
      const c = cell % width
      const r = (cell - c) / width
      return c >= chunk.column && r >= chunk.row && c < chunk.column + chunk.columns && r < chunk.row + chunk.rows ? (r - chunk.row) * chunk.columns + c - chunk.column : -1
    })
  const shape = io.input(port)
  if (shape?.kind !== 'number' && shape?.kind !== 'map') return null
  const lanes = shape.kind === 'number' ? shape.lanes.map(() => new Float32Array(from.length)) : []
  let picked: MapValue | null = shape.kind === 'map' ? resampleMap(shape.map, new Int32Array(from.length).fill(-1), io.width, io.height) : null
  for (const chunk of byChunk.values()) {
    const value = (await read(chunk)).input(port)
    const own = localFrom(chunk)
    if (value?.kind === 'number') {
      value.lanes.forEach((lane, k) => {
        const values = compOver(lane, chunk.columns, chunk.rows)
        const into = lanes[k]
        if (into) own.forEach((i, o) => {
          if (i >= 0) into[o] = values[i]
        })
      })
    }
    if (value?.kind === 'map' && picked) picked = pasteMap(picked, resampleMap(value.map, own, io.width, io.height), 0, 0, (i) => own[i] >= 0)
  }
  if (shape.kind === 'number') return numberValue(shape.type, shape.lanes.map((lane, k) => (isGrid(lane) ? gridOf(io.width, io.height, lanes[k]) : lane)))
  return picked ? { kind: 'map', map: rederiveTiles(picked) } : null
}

/** The largest value of input `port` over all of the map (every lane or channel), a pass chunk at a time; null when it has none. */
export async function gatherLargest(io: GraphNodeIO, read: AreaInputs, port: string): Promise<number | null> {
  let largest: number | null = null
  for (const area of passChunks(io.extent.width, io.extent.height)) {
    for (const values of (await fieldsIn(read, port, area)).values()) {
      for (const v of values) if (Number.isFinite(v) && (largest === null || v > largest)) largest = v
    }
  }
  return largest
}

/**
 * The passes of a node that reads as far past a cell as an input's largest value (a radius, Iterations), for when that
 * input is wired and so known only as it runs: its largest value over the map is gathered first, and each part is worked
 * out by `compute` over the part grown by `reachFor(largest)`, then cut back to the part. Unwired, the node's own `reach`
 * already widened what it is given, and `compute` runs on it as it is.
 */
export function measuredReach(port: string, reachFor: (largest: number) => number, compute: (io: GraphNodeIO) => GraphNodeResult | Promise<GraphNodeResult>): GraphNodePasses<GraphNodeIO, number | null> {
  return {
    gather: async (io, read) => (io.wired?.(port) ? gatherLargest(io, read, port) : null),
    give: async (io, largest, read) => {
      if (largest === null) return compute(io)
      const part = partOfIo(io)
      const around = grownArea(part, Math.max(0, Math.ceil(reachFor(largest))), io.extent.width, io.extent.height)
      const out = await compute(ioOver(io, around, await read(around)))
      return Object.fromEntries(Object.entries(out).map(([key, value]) => [key, value && cutValue(value, around, part)]))
    }
  }
}

/** The passes of a node with a Blur (`blurPort`, `blurReach`): a wired Blur is measured (`measuredReach`). */
export const blurPasses = (compute: (io: GraphNodeIO) => GraphNodeResult | Promise<GraphNodeResult>): GraphNodePasses<GraphNodeIO, number | null> => measuredReach('blur', (largest) => largest, compute)

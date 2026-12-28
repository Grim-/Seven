import { CellHeap } from 'agent_map_gen'
import { compOver, grownArea, partOfIo, sharedArea, type AreaInputs, type GraphNodeIO, type GridArea } from '@shared/graphTypes'
import { blankEdgeRows, edgeRows, edgeValue, PassGrid, sameEdgeRows, type EdgeRows } from './chunkEdges'
import { keptToMap, passChunksOver } from './passes'

/** How Flow & Drainage is set. */
export interface DrainSettings {
  fillPits: boolean
  riverThreshold: number
  maxRiverWidth: number
}

const DX8 = [-1, 0, 1, -1, 1, -1, 0, 1]
const DY8 = [-1, -1, -1, 0, 0, 1, 1, 1]
const DIST8 = [Math.SQRT2, 1, Math.SQRT2, 1, 1, Math.SQRT2, 1, Math.SQRT2]
const EPS = 1e-4
/** The outlet of a sea cell: water reaching it stops there. */
const SEA = -2

/** A chunk's ground: its height, and where it is land (left out: all of it). */
interface ChunkGround {
  height: Float32Array
  land: Float32Array | null
}

/** The water crossing into a chunk, and where the water leaving its edge cells ends. */
interface ChunkFlow {
  /** Water flowing into its cells from the chunks around it, by cell. */
  inflow: Map<number, number>
  /** That water by the chunk it comes from. */
  from: Map<string, Map<number, number>>
  /** The outlet (a cell of the map, row by row; `SEA`) each cell on its edges drains to; -1 not known yet. */
  outlets: Map<number, number>
}

/** What drainage gathers from all of the map: per chunk its level along its edges and what water crosses them, the most water any land cell gathers, and the watersheds' numbers by outlet. */
export interface Drained {
  levels: Map<string, EdgeRows>
  flows: Map<string, ChunkFlow>
  maxAcc: number
  basins: Map<number, number>
}

/** A chunk's height and land, read from Height / Map and Land Mask; null when it has no height. */
async function groundOf(read: AreaInputs, area: GridArea): Promise<ChunkGround | null> {
  const inputs = await read(area)
  const src = inputs.input('in')
  const lane = (v: ReturnType<typeof inputs.input>) => (v?.kind === 'number' && v.lanes[0] !== undefined ? compOver(v.lanes[0], area.columns, area.rows) : null)
  const height = src?.kind === 'map' ? (src.map.channels.height ?? null) : lane(src)
  if (!height) return null
  return { height, land: lane(inputs.input('land')) ?? (src?.kind === 'map' ? (src.map.channels.land ?? null) : null) }
}

/** A chunk's level (its ground filled so every cell drains away: Priority-Flood with a small slope), from the levels along the edges of the chunks around it. */
function levelOf(ground: ChunkGround, area: GridArea, grid: PassGrid, levels: ReadonlyMap<string, EdgeRows>, fill: boolean): Float32Array {
  const { columns: w, rows: h } = area
  if (!fill) return ground.height
  const out = new Float32Array(w * h).fill(Infinity)
  const heap = new CellHeap()
  const push = (i: number, k: number) => {
    if (!(k < out[i])) return
    out[i] = k
    heap.push(i, k)
  }
  const step = (from: number, j: number) => push(j, ground.height[j] <= from ? Math.fround(from + EPS) : ground.height[j])
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const c = area.column + x
      const r = area.row + y
      if (c === 0 || r === 0 || c === grid.width - 1 || r === grid.height - 1 || (ground.land && ground.land[i] < 0.5)) push(i, ground.height[i])
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) continue
      for (let d = 0; d < 8; d++) {
        if (x + DX8[d] >= 0 && y + DY8[d] >= 0 && x + DX8[d] < w && y + DY8[d] < h) continue
        const from = edgeValue(grid, levels, c + DX8[d], r + DY8[d])
        if (from !== undefined && Number.isFinite(from)) step(from, i)
      }
    }
  }
  while (heap.size) {
    const { i, k } = heap.pop()
    if (k > out[i]) continue
    const x = i % w
    const y = (i - x) / w
    for (let d = 0; d < 8; d++) {
      const nx = x + DX8[d]
      const ny = y + DY8[d]
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) step(out[i], ny * w + nx)
    }
  }
  return out
}

/** A chunk's drainage worked out from what crosses its edges: each cell's level, how much water it gathers, the water it passes on, and its outlet. */
function drainChunk(ground: ChunkGround, area: GridArea, grid: PassGrid, settings: DrainSettings, gathered: Pick<Drained, 'levels' | 'flows'>) {
  const { columns: w, rows: h } = area
  const holds = (c: number, r: number) => c >= area.column && r >= area.row && c < area.column + w && r < area.row + h
  const level = levelOf(ground, area, grid, gathered.levels, settings.fillPits)
  const levelAt = (c: number, r: number) => (holds(c, r) ? level[(r - area.row) * w + c - area.column] : edgeValue(grid, gathered.levels, c, r))
  const isSea = (i: number) => !!ground.land && ground.land[i] < 0.5
  // Each cell's steepest way down: a cell of this chunk (>= 0), one of the map past it (as -2 - its index in the map), or none (-1).
  const next = new Int32Array(w * h).fill(-1)
  const indeg = new Int32Array(w * h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (isSea(i)) continue
      let best = 0
      for (let d = 0; d < 8; d++) {
        const c = area.column + x + DX8[d]
        const r = area.row + y + DY8[d]
        const there = grid.inside(c, r) ? levelAt(c, r) : undefined
        if (there === undefined) continue
        const slope = (level[i] - there) / DIST8[d]
        if (!(slope > best)) continue
        best = slope
        next[i] = holds(c, r) ? (r - area.row) * w + c - area.column : -2 - (r * grid.width + c)
      }
      if (next[i] >= 0) indeg[next[i]]++
    }
  }
  const own = gathered.flows.get(PassGrid.key(area))
  const acc = new Float32Array(w * h)
  const queue: number[] = []
  for (let i = 0; i < w * h; i++) {
    acc[i] = (isSea(i) ? 0 : 1) + (own?.inflow.get(i) ?? 0)
    if (indeg[i] === 0) queue.push(i)
  }
  for (let head = 0; head < queue.length; head++) {
    const t = next[queue[head]]
    if (t < 0) continue
    acc[t] += acc[queue[head]]
    if (--indeg[t] === 0) queue.push(t)
  }
  const outflow = new Map<number, number>()
  for (let i = 0; i < w * h; i++) if (next[i] <= -2) outflow.set(-2 - next[i], (outflow.get(-2 - next[i]) ?? 0) + acc[i])
  // Each cell's outlet, from the last cell downhill: its own place when the water stops there or runs into the sea, else the outlet past the chunk.
  const outlet = new Int32Array(w * h).fill(-1)
  for (let k = queue.length - 1; k >= 0; k--) {
    const i = queue[k]
    if (isSea(i)) {
      outlet[i] = SEA
      continue
    }
    const t = next[i]
    const place = (area.row + Math.floor(i / w)) * grid.width + area.column + (i % w)
    if (t === -1) outlet[i] = place
    else if (t >= 0) outlet[i] = isSea(t) ? place : outlet[t]
    else {
      const c = (-2 - t) % grid.width
      const r = Math.floor((-2 - t) / grid.width)
      const there = grid.at(c, r)
      const past = gathered.flows.get(PassGrid.key(there))?.outlets.get((r - there.row) * there.columns + c - there.column) ?? -1
      outlet[i] = past === SEA ? place : past
    }
  }
  return { level, acc, outflow, outlet, isSea }
}

/** The outlets of a chunk's edge cells, as the chunks around it read them. */
function edgeOutlets(area: GridArea, outlet: Int32Array): Map<number, number> {
  const { columns: w, rows: h } = area
  const out = new Map<number, number>()
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (y === 0 || x === 0 || y === h - 1 || x === w - 1) out.set(y * w + x, outlet[y * w + x])
  return out
}

/** The water a chunk passes on, by the chunk it flows into and that chunk's cell. */
function passedOn(grid: PassGrid, outflow: Map<number, number>): Map<string, Map<number, number>> {
  const passed = new Map<string, Map<number, number>>()
  for (const [cell, amount] of outflow) {
    const c = cell % grid.width
    const r = Math.floor(cell / grid.width)
    const there = grid.at(c, r)
    const key = PassGrid.key(there)
    const into = passed.get(key) ?? new Map<number, number>()
    passed.set(key, into)
    const local = (r - there.row) * there.columns + c - there.column
    into.set(local, (into.get(local) ?? 0) + amount)
  }
  return passed
}

const sameAmounts = (a: Map<number, number>, b: Map<number, number>) => a.size === b.size && [...b].every(([i, v]) => a.get(i) === v)

/**
 * D8 drainage over all of the map a chunk at a time (`solveD8Drainage`): each chunk's level, the water it passes to the
 * chunks around it and the outlets its edge cells drain to are worked again as what crosses its edges changes, until
 * nothing does; then the most water any land cell gathers, and each watershed's number (by its outlet, in map order).
 */
export async function gatherDrainage(io: GraphNodeIO, read: AreaInputs, settings: DrainSettings): Promise<Drained> {
  const grid = new PassGrid(io.extent.width, io.extent.height)
  const chunks = grid.all()
  const gathered: Drained = { levels: new Map(), flows: new Map(), maxAcc: 1, basins: new Map() }
  for (const area of chunks) {
    gathered.levels.set(PassGrid.key(area), blankEdgeRows(area, settings.fillPits ? Infinity : Number.NaN))
    gathered.flows.set(PassGrid.key(area), { inflow: new Map(), from: new Map(), outlets: new Map() })
  }
  const byKey = new Map(chunks.map((c) => [PassGrid.key(c), c]))
  const waiting = new Set(byKey.keys())
  while (waiting.size) {
    const key = waiting.values().next().value as string
    waiting.delete(key)
    const area = byKey.get(key)!
    const ground = await groundOf(read, area)
    if (!ground) continue
    const drained = drainChunk(ground, area, grid, settings, gathered)
    const levels = edgeRows(drained.level, area.columns, area.rows)
    const outlets = edgeOutlets(area, drained.outlet)
    const own = gathered.flows.get(key)!
    const moved = !sameEdgeRows(gathered.levels.get(key), levels) || [...outlets].some(([i, o]) => own.outlets.get(i) !== o)
    gathered.levels.set(key, levels)
    own.outlets = outlets
    const around = grid.around(area).map(PassGrid.key)
    const passed = passedOn(grid, drained.outflow)
    // A chunk this one no longer passes water to has it taken back.
    for (const to of around) if (gathered.flows.get(to)?.from.has(key) && !passed.has(to)) passed.set(to, new Map())
    for (const [to, cells] of passed) {
      const flow = gathered.flows.get(to)!
      if (sameAmounts(flow.from.get(key) ?? new Map(), cells)) continue
      if (cells.size) flow.from.set(key, cells)
      else flow.from.delete(key)
      flow.inflow = new Map()
      for (const part of flow.from.values()) for (const [i, v] of part) flow.inflow.set(i, (flow.inflow.get(i) ?? 0) + v)
      waiting.add(to)
    }
    if (moved) for (const to of around) waiting.add(to)
  }
  const outlets = new Set<number>()
  for (const area of chunks) {
    const ground = await groundOf(read, area)
    if (!ground) continue
    const { acc, outlet, isSea } = drainChunk(ground, area, grid, settings, gathered)
    for (let i = 0; i < acc.length; i++) {
      if (isSea(i)) continue
      if (acc[i] > gathered.maxAcc) gathered.maxAcc = acc[i]
      if (outlet[i] >= 0) outlets.add(outlet[i])
    }
  }
  gathered.basins = new Map([...outlets].sort((a, b) => a - b).map((o, k) => [o, k + 1]))
  return gathered
}

/** Flow, Rivers and Watersheds over the part `io` works out, from what `gatherDrainage` gathered; rivers widen as far as Max River Width. */
export async function giveDrainage(io: GraphNodeIO, read: AreaInputs, settings: DrainSettings, drained: Drained): Promise<{ flow: Float32Array; rivers: Float32Array; watersheds: Float32Array }> {
  const grid = new PassGrid(io.extent.width, io.extent.height)
  const maxR = Math.max(0, Math.min(5, settings.maxRiverWidth - 1))
  const part = partOfIo(io)
  const around = grownArea(part, maxR, grid.width, grid.height)
  const inPart = (c: number, r: number) => c >= part.column && r >= part.row && c < part.column + part.columns && r < part.row + part.rows
  const flowAround = new Float32Array(around.columns * around.rows)
  const landAround = new Uint8Array(around.columns * around.rows).fill(1)
  const flow = new Float32Array(io.width * io.height)
  const watersheds = new Float32Array(io.width * io.height)
  const denom = Math.log1p(drained.maxAcc) || 1
  for (const raw of passChunksOver(around)) {
    const chunk = keptToMap(raw, grid.width, grid.height)
    const ground = await groundOf(read, chunk)
    if (!ground) continue
    const both = sharedArea(chunk, around)
    if (!both) continue
    const { acc, outlet, isSea } = drainChunk(ground, chunk, grid, settings, drained)
    for (let r = both.row; r < both.row + both.rows; r++) {
      for (let c = both.column; c < both.column + both.columns; c++) {
        const i = (r - chunk.row) * chunk.columns + c - chunk.column
        const a = (r - around.row) * around.columns + c - around.column
        if (isSea(i)) {
          landAround[a] = 0
          continue
        }
        const f = Math.min(1, Math.log1p(acc[i]) / denom)
        flowAround[a] = f
        if (!inPart(c, r)) continue
        const o = (r - part.row) * part.columns + c - part.column
        flow[o] = f
        watersheds[o] = outlet[i] >= 0 ? (drained.basins.get(outlet[i]) ?? 0) : 0
      }
    }
  }
  const rivers = new Float32Array(io.width * io.height)
  const span = Math.max(1e-4, 1 - settings.riverThreshold)
  for (let y = 0; y < around.rows; y++) {
    for (let x = 0; x < around.columns; x++) {
      const f = flowAround[y * around.columns + x]
      if (f < settings.riverThreshold) continue
      const rr = maxR > 0 ? Math.round(((f - settings.riverThreshold) / span) * maxR) : 0
      for (let dy = -rr; dy <= rr; dy++) {
        for (let dx = -rr; dx <= rr; dx++) {
          const c = around.column + x + dx
          const r = around.row + y + dy
          if (dx * dx + dy * dy > rr * rr || !inPart(c, r)) continue
          if (rr === 0 || landAround[(r - around.row) * around.columns + c - around.column]) rivers[(r - part.row) * part.columns + c - part.column] = 1
        }
      }
    }
  }
  return { flow, rivers, watersheds }
}

import { CellHeap, PATH_STEPS, pathNoise, randomFloat } from 'agent_map_gen'
import { compOver, isGrid, type AreaInputs, type AreaReading, type GridArea, type MapValue } from '@shared/graphTypes'
import { PassGrid } from './chunkEdges'
import { RegionCentroids } from './io'
import { mapShape } from './passKit'

/** How Carve Path finds its paths. */
export interface CarveSettings {
  seed: number
  count: number
  spacing: number
  costWeight: number
  uphill: number
  wander: number
  merge: number
  diagonal: boolean
}

/** What a chunk holds for the search: its cost spread 0..1 over the map's span, where paths end, may start, and start first. */
interface CarveChunk {
  area: GridArea
  cost: Float32Array
  sinks: Float32Array | null
  sources: Float32Array | null
  prefer: Float32Array
}

/** A lane of input `port` over an area. */
function laneIn(inputs: AreaReading, port: string, area: GridArea): Float32Array | null {
  const v = inputs.input(port)
  return v?.kind === 'number' && v.lanes[0] !== undefined ? compOver(v.lanes[0], area.columns, area.rows) : null
}

/** The raw Difficulty over an area: wired, else the map's height. */
const rawCost = (inputs: AreaReading, area: GridArea, map: MapValue | null) => laneIn(inputs, 'cost', area) ?? map?.channels.height ?? null

const mapOf = (inputs: AreaReading) => {
  const v = inputs.input('in')
  return v?.kind === 'map' ? v.map : null
}

/**
 * The chunks the search reads, worked out as it reaches them and kept a few at a time: the search jumps about, so
 * the ones used least lately make room.
 */
class CarveChunks {
  private readonly kept = new Map<string, CarveChunk>()
  private static readonly HELD = 64

  constructor(
    private readonly read: AreaInputs,
    readonly grid: PassGrid,
    private readonly span: { lo: number; hi: number }
  ) {}

  async chunk(area: GridArea): Promise<CarveChunk> {
    const key = PassGrid.key(area)
    const had = this.kept.get(key)
    if (had) {
      this.kept.delete(key)
      this.kept.set(key, had)
      return had
    }
    const inputs = await this.read(area)
    const map = mapOf(inputs)
    const land = mapShape(map)
    const raw = rawCost(inputs, area, map)
    const cells = area.columns * area.rows
    const cost = new Float32Array(cells)
    const { lo, hi } = this.span
    if (raw && hi > lo) for (let i = 0; i < cells; i++) cost[i] = ((Number.isFinite(raw[i]) ? raw[i] : 0) - lo) / (hi - lo)
    const one: CarveChunk = {
      area,
      cost,
      sinks: laneIn(inputs, 'sinks', area) ?? (land ? land.map((v) => (v < 0.5 ? 1 : 0)) : null),
      sources: laneIn(inputs, 'sources', area) ?? mapShape(map),
      prefer: laneIn(inputs, 'prefer', area) ?? cost
    }
    this.kept.set(key, one)
    if (this.kept.size > CarveChunks.HELD) this.kept.delete(this.kept.keys().next().value as string)
    return one
  }

  /** A cell's chunk and its place in it. */
  async at(cell: number): Promise<{ chunk: CarveChunk; i: number }> {
    const c = cell % this.grid.width
    const r = (cell - c) / this.grid.width
    const chunk = await this.chunk(this.grid.at(c, r))
    return { chunk, i: (r - chunk.area.row) * chunk.area.columns + c - chunk.area.column }
  }
}

/** The span of the raw Difficulty over all of the map, a chunk at a time (`normalizedField`: what isn't a number counts as 0). */
async function costSpan(read: AreaInputs, grid: PassGrid): Promise<{ lo: number; hi: number }> {
  let lo = Infinity
  let hi = -Infinity
  for (const area of grid.all()) {
    const inputs = await read(area)
    const raw = rawCost(inputs, area, mapOf(inputs))
    if (!raw) return { lo: 0, hi: 0 }
    for (const v of raw) {
      const x = Number.isFinite(v) ? v : 0
      if (x < lo) lo = x
      if (x > hi) hi = x
    }
  }
  return { lo, hi }
}

/** The centroids of the regions of Join Landmarks over all of the map, a chunk at a time; none when it isn't wired as a grid. */
async function landmarkPoints(read: AreaInputs, grid: PassGrid): Promise<{ x: number; y: number }[]> {
  const all = new RegionCentroids()
  let any = false
  for (const area of grid.all()) {
    const v = (await read(area)).input('points')
    const lane = v?.kind === 'number' ? v.lanes[0] : undefined
    if (!lane || !isGrid(lane)) continue
    any = true
    all.add(lane, { column: 0, row: 0, columns: area.columns, rows: area.rows }, area)
  }
  return any ? all.centroids().map(({ x, y }) => ({ x: Math.max(0, Math.min(grid.width - 1, Math.round(x))), y: Math.max(0, Math.min(grid.height - 1, Math.round(y))) })) : []
}

/**
 * Cheapest path from `start` to the first cell `isGoal` accepts (Dijkstra over `PATH_STEPS`): `stepCost(a, b)` is a
 * step's cost per unit of distance. Only the cells it reaches are kept, so it holds what it explores, never the map;
 * the chunks it steps into are read as it reaches them. Returns the cells from start to goal, or [] when none is reachable.
 */
async function cheapestPath(grid: PassGrid, start: number, isGoal: (cell: number) => Promise<boolean>, stepCost: (a: number, b: number) => Promise<number>, diagonal: boolean): Promise<number[]> {
  const { width, height } = grid
  const dist = new Map([[start, 0]])
  const from = new Map<number, number>()
  const heap = new CellHeap()
  heap.push(start, 0)
  const steps = diagonal ? PATH_STEPS : PATH_STEPS.slice(0, 4)
  let guard = width * height * 8
  while (heap.size && guard-- > 0) {
    const { i, k } = heap.pop()
    if (k > (dist.get(i) ?? Infinity)) continue
    if (i !== start && (await isGoal(i))) {
      const path: number[] = []
      for (let c: number | undefined = i; c !== undefined; c = from.get(c)) path.push(c)
      return path.reverse()
    }
    const x = i % width
    const y = (i - x) / width
    for (const [dx, dy, d] of steps) {
      const nx = x + dx
      const ny = y + dy
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
      const n = ny * width + nx
      const next = k + d * (await stepCost(i, n))
      if (next < (dist.get(n) ?? Infinity)) {
        dist.set(n, next)
        from.set(n, i)
        heap.push(n, next)
      }
    }
  }
  return []
}

/**
 * The paths Carve Path finds over all of the map (cells row by row): joining the Join Landmarks regions nearest first,
 * else from the best Starts (highest Start Preference, kept Start Spacing apart) to the nearest End, the map's edge, or
 * (with Merge) a path already found. Each search holds only the cells it reaches; the ground is read a chunk at a time.
 */
export async function gatherPaths(read: AreaInputs, extent: { width: number; height: number }, s: CarveSettings): Promise<number[][]> {
  const grid = new PassGrid(extent.width, extent.height)
  const { width, height } = extent
  const chunks = new CarveChunks(read, grid, await costSpan(read, grid))
  const onPath = new Set<number>()
  const paths: number[][] = []
  const record = (path: number[]) => {
    if (!path.length) return
    for (const c of path) onPath.add(c)
    paths.push(path)
  }
  const costOf = async (cell: number) => {
    const { chunk, i } = await chunks.at(cell)
    return chunk.cost[i]
  }
  const stepCost = async (a: number, b: number) => {
    const ca = await costOf(a)
    const cb = await costOf(b)
    const x = b % width
    const base = 1 + s.costWeight * cb + s.uphill * 10 * Math.max(0, cb - ca) + s.wander * 4 * pathNoise(s.seed, x, (b - x) / width)
    return onPath.has(b) ? base * (1 - s.merge) + 0.05 : base
  }
  const isSink = async (cell: number) => {
    const x = cell % width
    const y = (cell - x) / width
    if (x === 0 || y === 0 || x === width - 1 || y === height - 1) return true
    const { chunk, i } = await chunks.at(cell)
    return chunk.sinks ? chunk.sinks[i] >= 0.5 : false
  }
  const points = await landmarkPoints(read, grid)
  if (points.length >= 2) {
    const joined = [0]
    while (joined.length < points.length) {
      let best: { a: number; b: number; d: number } | null = null
      for (const a of joined) {
        for (let b = 0; b < points.length; b++) {
          if (joined.includes(b)) continue
          const d = Math.hypot(points[a].x - points[b].x, points[a].y - points[b].y)
          if (!best || d < best.d) best = { a, b, d }
        }
      }
      if (!best) break
      joined.push(best.b)
      const goal = points[best.b].y * width + points[best.b].x
      record(await cheapestPath(grid, points[best.a].y * width + points[best.a].x, async (cell) => cell === goal, stepCost, s.diagonal))
    }
    return paths
  }
  for (const start of await pickStarts(chunks, s)) {
    record(await cheapestPath(grid, start, async (cell) => (await isSink(cell)) || (s.merge > 0 && onPath.has(cell)), stepCost, s.diagonal))
  }
  return paths
}

/**
 * The cells paths start from: the Starts not on an End nor the map's edge, best Start Preference first (ties broken by
 * the seed), each Start Spacing from those picked; one pass over the map, a chunk at a time, per start picked.
 */
async function pickStarts(chunks: CarveChunks, s: CarveSettings): Promise<number[]> {
  const { grid } = chunks
  const count = Math.max(0, Math.round(s.count))
  const spacing = Math.max(0, s.spacing)
  const starts: { i: number; x: number; y: number }[] = []
  while (starts.length < count) {
    let best: { i: number; score: number; x: number; y: number } | null = null
    for (const area of grid.all()) {
      const chunk = await chunks.chunk(area)
      for (let y = 0; y < area.rows; y++) {
        for (let x = 0; x < area.columns; x++) {
          const local = y * area.columns + x
          const gx = area.column + x
          const gy = area.row + y
          const cell = gy * grid.width + gx
          const onEdge = gx === 0 || gy === 0 || gx === grid.width - 1 || gy === grid.height - 1
          if (onEdge || (chunk.sinks && chunk.sinks[local] >= 0.5)) continue
          if (chunk.sources && !(chunk.sources[local] >= 0.5)) continue
          if (starts.some((p) => Math.hypot(p.x - gx, p.y - gy) < spacing)) continue
          const score = -chunk.prefer[local] + randomFloat(s.seed, 'carve-tie', cell) * 1e-3
          if (!best || score < best.score || (score === best.score && cell < best.i)) best = { i: cell, score, x: gx, y: gy }
        }
      }
    }
    if (!best) break
    starts.push(best)
  }
  return starts.map((p) => p.i)
}

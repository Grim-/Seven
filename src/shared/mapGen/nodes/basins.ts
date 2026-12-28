import { CellHeap } from 'agent_map_gen'
import { compOver, partOfIo, sharedArea, type AreaInputs, type GraphNodeIO, type GridArea } from '@shared/graphTypes'
import { edgeRows, edgeValue, PassGrid, settleEdges, type EdgeRows } from './chunkEdges'
import { keptToMap, passChunksOver } from './passes'
import { labelPieces, Pieces } from 'agent_map_gen'

/** What a flood is set to: `fillBasins`'s mode and settings. */
export interface FloodSettings {
  mode: 'depressions' | 'below'
  level: number
  minArea: number
  softness: number
}

/** What a flood gathers from all of the map: the ground's span, each chunk's flood level along its edges, and the flooded pieces. */
export interface Flooded {
  lo: number
  hi: number
  /** Per chunk, its flood level along its edges (depressions only). */
  edges: Map<string, EdgeRows>
  pieces: Pieces
  /** The pieces touching a Keep Near cell. */
  seeded: Set<number>
  /** The deepest raw depth of the pieces kept. */
  deepest: number
}

/** A chunk's ground (a channel of the wired Map, or a wired Float) and Keep Near cells, read with `read`. */
async function groundOf(read: AreaInputs, area: GridArea): Promise<{ ground: Float32Array | null; seeds: Float32Array | null }> {
  const inputs = await read(area)
  const lane = (port: string) => {
    const v = inputs.input(port)
    return v?.kind === 'number' && v.lanes[0] !== undefined ? compOver(v.lanes[0], area.columns, area.rows) : null
  }
  const map = inputs.input('in')
  return { ground: lane('field') ?? (map?.kind === 'map' ? (map.map.channels.height ?? null) : null), seeds: lane('seeds') }
}

/** The ground spread 0..1 over its span on all of the map (`normalizedField`: what isn't a number counts as 0; a flat one is all 0). */
const spread = (ground: Float32Array | null, cells: number, lo: number, hi: number): Float32Array => {
  const out = new Float32Array(cells)
  if (!ground || !(hi > lo)) return out
  for (let i = 0; i < cells; i++) out[i] = ((Number.isFinite(ground[i]) ? ground[i] : 0) - lo) / (hi - lo)
  return out
}

const SIDE_STEPS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1]
] as const

/**
 * A chunk's flood level filled from the map's edge (`fillBasins` depressions): from its own cells on the map's edge and
 * the levels along the edges of the chunks beside it, the level each cell must rise to before water drains away.
 */
function floodChunk(n: Float32Array, area: GridArea, grid: PassGrid, edges: ReadonlyMap<string, EdgeRows>): Float64Array {
  const { columns: w, rows: h } = area
  const filled = new Float64Array(w * h).fill(Infinity)
  const heap = new CellHeap()
  const seed = (i: number, v: number) => {
    if (!(v < filled[i])) return
    filled[i] = v
    heap.push(i, v)
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) continue
      const i = y * w + x
      const c = area.column + x
      const r = area.row + y
      if (c === 0 || r === 0 || c === grid.width - 1 || r === grid.height - 1) seed(i, n[i])
      for (const [dx, dy] of SIDE_STEPS) {
        if (x + dx >= 0 && y + dy >= 0 && x + dx < w && y + dy < h) continue
        const past = edgeValue(grid, edges, c + dx, r + dy)
        if (past !== undefined && Number.isFinite(past)) seed(i, Math.max(n[i], past))
      }
    }
  }
  while (heap.size) {
    const { i: cell, k: key } = heap.pop()
    if (key > filled[cell]) continue
    const x = cell % w
    const y = (cell - x) / w
    for (const [dx, dy] of SIDE_STEPS) {
      if (x + dx < 0 || y + dy < 0 || x + dx >= w || y + dy >= h) continue
      const j = (y + dy) * w + x + dx
      seed(j, Math.max(n[j], filled[cell]))
    }
  }
  return filled
}

/** How deep the flood is at each cell of a chunk (0 where it is dry). */
function rawDepth(n: Float32Array, area: GridArea, settings: FloodSettings, grid: PassGrid, edges: ReadonlyMap<string, EdgeRows>): Float32Array {
  const level = settings.mode === 'below' ? null : floodChunk(n, area, grid, edges)
  const at = Math.min(1, Math.max(0, settings.level))
  return n.map((v, i) => Math.max(0, (level ? level[i] : at) - v))
}

/**
 * Floods the low ground over all of the map a chunk at a time (`fillBasins`): the ground's span; for depressions, each
 * chunk's level filled from the map's edge, settled across chunk borders; then the flooded pieces, which of them touch
 * Keep Near, and the deepest kept.
 */
export async function gatherFlood(io: GraphNodeIO, read: AreaInputs, settings: FloodSettings): Promise<Flooded> {
  const grid = new PassGrid(io.extent.width, io.extent.height)
  const chunks = grid.all()
  let lo = Infinity
  let hi = -Infinity
  for (const area of chunks) {
    const { ground } = await groundOf(read, area)
    for (const v of ground ?? new Float32Array(area.columns * area.rows)) {
      const x = Number.isFinite(v) ? v : 0
      if (x < lo) lo = x
      if (x > hi) hi = x
    }
  }
  const edges = new Map<string, EdgeRows>()
  const groundIn = async (area: GridArea) => spread((await groundOf(read, area)).ground, area.columns * area.rows, lo, hi)
  if (settings.mode === 'depressions') await settleEdges(grid, edges, async (area) => edgeRows(floodChunk(await groundIn(area), area, grid, edges), area.columns, area.rows), true)
  const pieces = new Pieces(grid.width, grid.height)
  const seededIds = new Set<number>()
  const peaks = new Map<number, number>()
  for (const area of chunks) {
    const { ground, seeds } = await groundOf(read, area)
    const raw = rawDepth(spread(ground, area.columns * area.rows, lo, hi), area, settings, grid, edges)
    const { labels, count } = labelPieces(raw, area.columns, area.rows, (v) => v > 0)
    pieces.add(area, labels, count)
    labels.forEach((label, i) => {
      if (!label) return
      const id = pieces.local(area, label)
      peaks.set(id, Math.max(peaks.get(id) ?? 0, raw[i]))
      if (seeds && seeds[i] >= 0.5) seededIds.add(id)
    })
  }
  const seeded = new Set([...seededIds].map((id) => pieces.root(id)))
  const anySeeds = io.input('seeds') !== null
  let deepest = 0
  for (const [id, peak] of peaks) {
    const piece = pieces.root(id)
    if (pieces.size(piece) >= settings.minArea && (!anySeeds || seeded.has(piece)) && peak > deepest) deepest = peak
  }
  return { lo, hi, edges, pieces, seeded, deepest }
}

/** The flood's Basin and Depth over the part `io` works out, from what `gatherFlood` gathered. */
export async function giveFlood(io: GraphNodeIO, read: AreaInputs, settings: FloodSettings, gathered: Flooded): Promise<{ mask: Float32Array; depth: Float32Array }> {
  const grid = new PassGrid(io.extent.width, io.extent.height)
  const mask = new Float32Array(io.width * io.height)
  const depth = new Float32Array(io.width * io.height)
  const anySeeds = io.input('seeds') !== null
  const softness = Math.max(0, settings.softness)
  const part = partOfIo(io)
  for (const raw of passChunksOver(part)) {
    const chunk = keptToMap(raw, grid.width, grid.height)
    const both = sharedArea(chunk, part)
    if (!both) continue
    const { ground } = await groundOf(read, chunk)
    const raws = rawDepth(spread(ground, chunk.columns * chunk.rows, gathered.lo, gathered.hi), chunk, settings, grid, gathered.edges)
    const { labels } = labelPieces(raws, chunk.columns, chunk.rows, (v) => v > 0)
    for (let r = both.row; r < both.row + both.rows; r++) {
      for (let c = both.column; c < both.column + both.columns; c++) {
        const i = (r - chunk.row) * chunk.columns + c - chunk.column
        const piece = gathered.pieces.pieceOf(chunk, labels[i])
        if (piece < 0 || gathered.pieces.size(piece) < settings.minArea || (anySeeds && !gathered.seeded.has(piece))) continue
        const d = gathered.deepest > 0 ? raws[i] / gathered.deepest : 0
        const o = (r - io.row) * io.width + c - io.column
        depth[o] = d
        mask[o] = softness > 0 ? Math.min(1, d / softness) : 1
      }
    }
  }
  return { mask, depth }
}

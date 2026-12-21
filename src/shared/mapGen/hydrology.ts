/**
 * Pure D8 hydrological drainage solver with flat-typed-array Priority-Flood depression filling.
 * Zero per-cell object allocations so 512×512 grids stay fast and GC-clean.
 */

const DX8 = [-1, 0, 1, -1, 1, -1, 0, 1]
const DY8 = [-1, -1, -1, 0, 0, 1, 1, 1]
const DIST8 = [Math.SQRT2, 1, Math.SQRT2, 1, 1, Math.SQRT2, 1, Math.SQRT2]

/** Flat binary min-heap keyed by Float32 elevation. */
class MinHeap {
  private readonly ids: Int32Array
  private readonly keys: Float32Array
  size = 0

  constructor(capacity: number) {
    this.ids = new Int32Array(capacity)
    this.keys = new Float32Array(capacity)
  }

  push(id: number, key: number): void {
    let i = this.size++
    this.ids[i] = id
    this.keys[i] = key
    while (i > 0) {
      const p = (i - 1) >> 1
      if (this.keys[p] <= key) break
      this.ids[i] = this.ids[p]
      this.keys[i] = this.keys[p]
      i = p
    }
    this.ids[i] = id
    this.keys[i] = key
  }

  pop(): number {
    const top = this.ids[0]
    const n = --this.size
    if (n > 0) {
      const id = this.ids[n]
      const key = this.keys[n]
      let i = 0
      while (true) {
        const l = (i << 1) + 1
        if (l >= n) break
        const r = l + 1
        const c = r < n && this.keys[r] < this.keys[l] ? r : l
        if (key <= this.keys[c]) break
        this.ids[i] = this.ids[c]
        this.keys[i] = this.keys[c]
        i = c
      }
      this.ids[i] = id
      this.keys[i] = key
    }
    return top
  }
}

/**
 * Priority-Flood depression filling (Barnes 2014).
 * Seeds map edges and any non-land outlet cells, raising interior pits with a tiny epsilon slope
 * so every interior cell drains continuously to an outlet.
 */
export function fillDepressions(height: Float32Array, w: number, h: number, land?: Float32Array | null): Float32Array {
  const n = w * h
  const out = new Float32Array(height)
  const closed = new Uint8Array(n)
  const heap = new MinHeap(n)

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      const isEdge = x === 0 || y === 0 || x === w - 1 || y === h - 1
      const isSea = land ? land[i] < 0.5 : false
      if (isEdge || isSea) {
        closed[i] = 1
        heap.push(i, out[i])
      }
    }
  }

  const eps = 1e-4
  while (heap.size > 0) {
    const i = heap.pop()
    const x = i % w
    const y = (i - x) / w
    const ci = out[i]
    for (let d = 0; d < 8; d++) {
      const nx = x + DX8[d]
      const ny = y + DY8[d]
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
      const ni = ny * w + nx
      if (closed[ni]) continue
      closed[ni] = 1
      if (out[ni] <= ci) out[ni] = ci + eps
      heap.push(ni, out[ni])
    }
  }
  return out
}

export interface DrainageResult {
  flow: Float32Array
  rivers: Float32Array
  watersheds: Float32Array
}

export function solveD8Drainage(
  height: Float32Array,
  w: number,
  h: number,
  opts: { land?: Float32Array | null; fillPits: boolean; riverThreshold: number; maxRiverWidth: number }
): DrainageResult {
  const n = w * h
  const { land, fillPits, riverThreshold, maxRiverWidth } = opts
  const elev = fillPits ? fillDepressions(height, w, h, land) : height

  // 1. D8 steepest-descent downstream pointer (-1 = sink/outlet)
  const next = new Int32Array(n)
  next.fill(-1)
  const indeg = new Int32Array(n)

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (land && land[i] < 0.5) continue
      const z = elev[i]
      let bestSlope = 0
      let bestTarget = -1
      for (let d = 0; d < 8; d++) {
        const nx = x + DX8[d]
        const ny = y + DY8[d]
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
        const ni = ny * w + nx
        const slope = (z - elev[ni]) / DIST8[d]
        if (slope > bestSlope) {
          bestSlope = slope
          bestTarget = ni
        }
      }
      if (bestTarget >= 0) {
        next[i] = bestTarget
        indeg[bestTarget]++
      }
    }
  }

  // 2. Topological accumulation (Kahn's queue)
  const order = new Int32Array(n)
  let head = 0
  let tail = 0
  const acc = new Float32Array(n)

  for (let i = 0; i < n; i++) {
    acc[i] = land && land[i] < 0.5 ? 0 : 1
    if (indeg[i] === 0) order[tail++] = i
  }

  while (head < tail) {
    const i = order[head++]
    const t = next[i]
    if (t >= 0) {
      acc[t] += acc[i]
      if (--indeg[t] === 0) order[tail++] = t
    }
  }

  // 3. Log-normalized flow (0..1)
  let maxAcc = 1
  for (let i = 0; i < n; i++) {
    if ((!land || land[i] >= 0.5) && acc[i] > maxAcc) maxAcc = acc[i]
  }
  const denom = Math.log1p(maxAcc) || 1
  const flow = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    if (land && land[i] < 0.5) continue
    flow[i] = Math.min(1, Math.log1p(acc[i]) / denom)
  }

  // 4. River mask with optional width scaling by excess flow
  const rivers = new Float32Array(n)
  const maxR = Math.max(0, Math.min(5, maxRiverWidth - 1))
  const span = Math.max(1e-4, 1 - riverThreshold)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x
      if (flow[i] < riverThreshold) continue
      const r = maxR > 0 ? Math.round(((flow[i] - riverThreshold) / span) * maxR) : 0
      if (r === 0) {
        rivers[i] = 1
      } else {
        const r2 = r * r
        for (let dy = -r; dy <= r; dy++) {
          const ny = y + dy
          if (ny < 0 || ny >= h) continue
          for (let dx = -r; dx <= r; dx++) {
            if (dx * dx + dy * dy > r2) continue
            const nx = x + dx
            if (nx < 0 || nx >= w) continue
            const ni = ny * w + nx
            if (!land || land[ni] >= 0.5) rivers[ni] = 1
          }
        }
      }
    }
  }

  // 5. Watershed basin IDs (reverse topological propagation from terminal sinks/outlets)
  const watersheds = new Float32Array(n)
  let nextBasin = 1
  for (let k = tail - 1; k >= 0; k--) {
    const i = order[k]
    if (land && land[i] < 0.5) continue
    const t = next[i]
    if (t < 0 || (land && land[t] < 0.5)) {
      watersheds[i] = nextBasin++
    } else {
      watersheds[i] = watersheds[t] || (watersheds[t] = nextBasin++)
    }
  }

  return { flow, rivers, watersheds }
}

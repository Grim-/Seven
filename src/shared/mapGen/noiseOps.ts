import { octavesNoise } from 'agent_map_gen/Noise.js'

export type NoiseMode = 'perlin' | 'ridged' | 'billow' | 'warped'
export type WorleyMetric = 'euclidean' | 'manhattan' | 'chebyshev'

/** Multi-octave ridged multifractal noise normalized to [0, 1]. Great for mountain spines and cracks. */
export function ridgedNoise(seed: number, x: number, y: number, octaves: number, scale: number, persistence: number): number {
  let sum = 0
  let amp = 1
  let freq = scale
  let norm = 0
  let weight = 1
  for (let o = 0; o < octaves; o++) {
    const n = octavesNoise(seed + o * 1013, x, y, 1, freq, 0.5)
    let ridge = 1 - Math.abs(n * 2 - 1)
    ridge *= ridge * weight
    weight = Math.max(0, Math.min(1, ridge * 2))
    sum += ridge * amp
    norm += amp
    amp *= persistence
    freq *= 2
  }
  return norm > 0 ? Math.max(0, Math.min(1, sum / norm)) : 0
}

/** Multi-octave billow (puffy cloud / rolling hill) noise normalized to [0, 1]. */
export function billowNoise(seed: number, x: number, y: number, octaves: number, scale: number, persistence: number): number {
  let sum = 0
  let amp = 1
  let freq = scale
  let norm = 0
  for (let o = 0; o < octaves; o++) {
    const n = octavesNoise(seed + o * 1619, x, y, 1, freq, 0.5)
    sum += Math.abs(n * 2 - 1) * amp
    norm += amp
    amp *= persistence
    freq *= 2
  }
  return norm > 0 ? Math.max(0, Math.min(1, sum / norm)) : 0
}

/** Single-step domain-warped fBm noise normalized to [0, 1]. */
export function warpedNoise(seed: number, x: number, y: number, octaves: number, scale: number, persistence: number, warpStrength: number): number {
  const span = scale > 0 ? warpStrength / scale : 0
  const wx = (octavesNoise(seed + 4127, x, y, Math.max(1, octaves - 1), scale, persistence) - 0.5) * 2 * span
  const wy = (octavesNoise(seed + 7919, x + 31.7, y + 67.3, Math.max(1, octaves - 1), scale, persistence) - 0.5) * 2 * span
  return octavesNoise(seed + 1301, x + wx, y + wy, octaves, scale, persistence)
}

/** Deterministic integer cell hash returning [0, 1). */
/** A number in [0, 1) worked out from a cell (or any whole-number point) and a seed alone: the same however a map is cut or walked. */
export function cellHash(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function metricDist(dx: number, dy: number, metric: WorleyMetric): number {
  const ax = Math.abs(dx)
  const ay = Math.abs(dy)
  if (metric === 'manhattan') return ax + ay
  if (metric === 'chebyshev') return ax > ay ? ax : ay
  return Math.hypot(ax, ay)
}

export interface WorleyResult {
  f1: Float32Array
  f2: Float32Array
  edge: Float32Array
  cellId: Float32Array
}

/** How many Voronoi cell IDs there are: each is a whole number a Float holds exactly. */
const WORLEY_IDS = (1 << 24) - 2

/**
 * Fast 3×3 neighborhood Worley / Voronoi cellular field.
 * `f1`, `f2`, and `edge` (`f2 - f1`) are normalized to [0, 1]; `cellId` holds each Voronoi cell's positive ID, worked out
 * from the cell alone, so it is the same whichever part of the map is worked out. The field covers `w` × `h` cells from
 * (`column`, `row`) of the map.
 */
export function worleyField(
  seed: number,
  column: number,
  row: number,
  w: number,
  h: number,
  opts: { scale: number; jitter: number; metric: WorleyMetric }
): WorleyResult {
  const { scale, jitter, metric } = opts
  const size = w * h
  const f1 = new Float32Array(size)
  const f2 = new Float32Array(size)
  const edge = new Float32Array(size)
  const cellId = new Float32Array(size)

  const maxF1 = metric === 'manhattan' ? 2 : metric === 'chebyshev' ? 1 : Math.SQRT2
  const maxF2 = metric === 'manhattan' ? 3 : metric === 'chebyshev' ? 1.5 : 2.1
  for (let y = 0; y < h; y++) {
    const sy = (row + y) * scale
    const cy = Math.floor(sy)
    for (let x = 0; x < w; x++) {
      const sx = (column + x) * scale
      const cx = Math.floor(sx)
      let d1 = 1e9
      let d2 = 1e9
      let bestX = 0
      let bestY = 0

      for (let oy = -1; oy <= 1; oy++) {
        const ny = cy + oy
        for (let ox = -1; ox <= 1; ox++) {
          const nx = cx + ox
          const fx = nx + 0.5 + (cellHash(nx, ny, seed + 17) - 0.5) * jitter
          const fy = ny + 0.5 + (cellHash(nx, ny, seed + 911) - 0.5) * jitter
          const d = metricDist(fx - sx, fy - sy, metric)
          if (d < d1) {
            d2 = d1
            d1 = d
            bestX = nx
            bestY = ny
          } else if (d < d2) {
            d2 = d
          }
        }
      }

      const idx = y * w + x
      f1[idx] = Math.min(1, d1 / maxF1)
      f2[idx] = Math.min(1, d2 / maxF2)
      edge[idx] = Math.min(1, (d2 - d1) / maxF1)
      cellId[idx] = 1 + Math.floor(cellHash(bestX, bestY, seed + 4099) * WORLEY_IDS)
    }
  }

  return { f1, f2, edge, cellId }
}

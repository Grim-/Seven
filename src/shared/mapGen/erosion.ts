/**
 * Pure deterministic hydraulic (droplet) and thermal (talus relaxation) erosion solvers.
 * Both return the sculpted `height` plus normalized 0..1 erosion & deposition masks for biome/material blending.
 */

function mulberry32(seed: number): () => number {
  let a = seed | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Normalizes a non-negative delta field to [0, 1] using a robust 99th-percentile ceiling so outliers don't crush contrast. */
function normalizeMask(raw: Float32Array): Float32Array {
  const n = raw.length
  const out = new Float32Array(n)
  let max = 0
  let nonZero = 0
  for (let i = 0; i < n; i++) {
    const v = raw[i]
    if (v > 0) {
      nonZero++
      if (v > max) max = v
    }
  }
  if (max <= 1e-8 || nonZero === 0) return out

  // Fast 256-bin histogram to approximate the 99th percentile of non-zero deltas in O(N) without sorting.
  const bins = new Int32Array(256)
  const invMax = 255 / max
  for (let i = 0; i < n; i++) {
    const v = raw[i]
    if (v > 0) bins[Math.min(255, Math.floor(v * invMax))]++
  }
  const target = Math.max(1, Math.floor(nonZero * 0.99))
  let acc = 0
  let p99 = max
  for (let b = 0; b < 256; b++) {
    acc += bins[b]
    if (acc >= target) {
      p99 = ((b + 1) / 256) * max
      break
    }
  }
  const denom = Math.max(1e-8, p99)
  for (let i = 0; i < n; i++) {
    const v = raw[i] / denom
    out[i] = v <= 0 ? 0 : v >= 1 ? 1 : v
  }
  return out
}

export interface HydraulicErosionOptions {
  droplets: number
  rain: number
  erodeSpeed: number
  depositSpeed: number
  evaporate: number
  radius: number
}

export interface HydraulicErosionResult {
  height: Float32Array
  erosion: Float32Array
  sediment: Float32Array
}

/**
 * Droplet-based hydraulic erosion (Beyer / Lague formulation).
 * Scales droplet count gently with grid area relative to 256×256 so Draft previews don't over-erode.
 */
export function hydraulicErosion(
  input: Float32Array,
  w: number,
  h: number,
  seed: number,
  opts: HydraulicErosionOptions
): HydraulicErosionResult {
  const height = new Float32Array(input)
  const eroded = new Float32Array(w * h)
  const deposited = new Float32Array(w * h)
  if (w < 3 || h < 3) return { height, erosion: eroded, sediment: deposited }

  const radius = Math.max(1, Math.min(6, Math.round(opts.radius)))
  const brushDx: number[] = []
  const brushDy: number[] = []
  const brushW: number[] = []
  let wSum = 0
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const dist = Math.hypot(dx, dy)
      if (dist <= radius) {
        const weight = 1 - dist / (radius + 0.001)
        brushDx.push(dx)
        brushDy.push(dy)
        brushW.push(weight)
        wSum += weight
      }
    }
  }
  for (let k = 0; k < brushW.length; k++) brushW[k] /= wSum || 1

  // Normalize height span so parameters behave consistently whether height is 0..1 or 0..32.
  let minH = Infinity
  let maxH = -Infinity
  for (let i = 0; i < height.length; i++) {
    const v = height[i]
    if (v < minH) minH = v
    if (v > maxH) maxH = v
  }
  const span = maxH - minH
  if (!(span > 1e-6)) return { height, erosion: eroded, sediment: deposited }
  for (let i = 0; i < height.length; i++) height[i] = (height[i] - minH) / span

  const areaScale = Math.max(0.08, Math.min(4, (w * h) / (256 * 256)))
  const count = Math.max(100, Math.min(120000, Math.round(opts.droplets * areaScale)))
  const rand = mulberry32(seed + 19937)

  const inertia = 0.05
  const minSlope = 0.01
  const capacityFactor = 4
  const gravity = 4
  const maxSteps = 48
  const rainInit = Math.max(0.05, opts.rain)
  const erodeSpeed = Math.max(0.01, Math.min(1, opts.erodeSpeed))
  const depositSpeed = Math.max(0.01, Math.min(1, opts.depositSpeed))
  const evap = Math.max(0.002, Math.min(0.5, opts.evaporate))

  for (let d = 0; d < count; d++) {
    let px = rand() * (w - 2)
    let py = rand() * (h - 2)
    let dx = 0
    let dy = 0
    let speed = 1
    let water = rainInit
    let sed = 0

    for (let step = 0; step < maxSteps; step++) {
      const ix = Math.floor(px)
      const iy = Math.floor(py)
      if (ix < 0 || ix >= w - 1 || iy < 0 || iy >= h - 1) break
      const fx = px - ix
      const fy = py - iy
      const i00 = iy * w + ix
      const h00 = height[i00]
      const h10 = height[i00 + 1]
      const h01 = height[i00 + w]
      const h11 = height[i00 + w + 1]

      const gx = (h10 - h00) * (1 - fy) + (h11 - h01) * fy
      const gy = (h01 - h00) * (1 - fx) + (h11 - h10) * fx
      const curH = h00 * (1 - fx) * (1 - fy) + h10 * fx * (1 - fy) + h01 * (1 - fx) * fy + h11 * fx * fy

      dx = dx * inertia - gx * (1 - inertia)
      dy = dy * inertia - gy * (1 - inertia)
      const len = Math.hypot(dx, dy)
      if (len > 1e-6) {
        dx /= len
        dy /= len
      } else {
        const a = rand() * Math.PI * 2
        dx = Math.cos(a)
        dy = Math.sin(a)
      }

      const nx = px + dx
      const ny = py + dy
      if (nx < 0 || nx >= w - 1 || ny < 0 || ny >= h - 1) break

      const nix = Math.floor(nx)
      const niy = Math.floor(ny)
      const nfx = nx - nix
      const nfy = ny - niy
      const ni00 = niy * w + nix
      const newH =
        height[ni00] * (1 - nfx) * (1 - nfy) +
        height[ni00 + 1] * nfx * (1 - nfy) +
        height[ni00 + w] * (1 - nfx) * nfy +
        height[ni00 + w + 1] * nfx * nfy

      const dh = newH - curH
      const cap = Math.max(-dh, minSlope) * speed * water * capacityFactor

      if (sed > cap || dh > 0) {
        const amount = dh > 0 ? Math.min(dh, sed) : (sed - cap) * depositSpeed
        sed -= amount
        const w00 = (1 - fx) * (1 - fy) * amount
        const w10 = fx * (1 - fy) * amount
        const w01 = (1 - fx) * fy * amount
        const w11 = fx * fy * amount
        height[i00] += w00
        height[i00 + 1] += w10
        height[i00 + w] += w01
        height[i00 + w + 1] += w11
        deposited[i00] += w00
        deposited[i00 + 1] += w10
        deposited[i00 + w] += w01
        deposited[i00 + w + 1] += w11
      } else {
        const amount = Math.min((cap - sed) * erodeSpeed, -dh)
        for (let k = 0; k < brushW.length; k++) {
          const bx = ix + brushDx[k]
          const by = iy + brushDy[k]
          if (bx < 0 || bx >= w || by < 0 || by >= h) continue
          const bi = by * w + bx
          const delta = Math.min(height[bi], amount * brushW[k])
          height[bi] -= delta
          eroded[bi] += delta
          sed += delta
        }
      }

      speed = Math.sqrt(Math.max(0.01, speed * speed - dh * gravity))
      water *= 1 - evap
      px = nx
      py = ny
      if (water < 0.01) break
    }
  }

  for (let i = 0; i < height.length; i++) height[i] = minH + height[i] * span

  return {
    height,
    erosion: normalizeMask(eroded),
    sediment: normalizeMask(deposited)
  }
}

export interface ThermalErosionOptions {
  iterations: number
  talus: number
  strength: number
}

export interface ThermalErosionResult {
  height: Float32Array
  erosion: Float32Array
  talus: Float32Array
}

const TDX = [-1, 0, 1, -1, 1, -1, 0, 1]
const TDY = [-1, -1, -1, 0, 0, 1, 1, 1]

/**
 * Iterative talus-angle slope relaxation.
 * Uses two ping-pong buffers (zero per-iteration allocations) and emits normalized bedrock erosion & talus scree masks.
 */
export function thermalErosion(
  input: Float32Array,
  w: number,
  h: number,
  opts: ThermalErosionOptions
): ThermalErosionResult {
  const n = w * h
  let cur = new Float32Array(input)
  let next = new Float32Array(input)
  const eroded = new Float32Array(n)
  const talusAcc = new Float32Array(n)
  if (w < 3 || h < 3) return { height: cur, erosion: eroded, talus: talusAcc }

  let minH = Infinity
  let maxH = -Infinity
  for (let i = 0; i < n; i++) {
    const v = cur[i]
    if (v < minH) minH = v
    if (v > maxH) maxH = v
  }
  const span = maxH - minH
  if (!(span > 1e-6)) return { height: cur, erosion: eroded, talus: talusAcc }
  for (let i = 0; i < n; i++) cur[i] = (cur[i] - minH) / span

  const iters = Math.max(1, Math.min(200, Math.round(opts.iterations)))
  const talus = Math.max(0.001, opts.talus)
  const strength = Math.max(0.01, Math.min(1, opts.strength))
  const diffs = new Float32Array(8)

  for (let it = 0; it < iters; it++) {
    next.set(cur)
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x
        const z = cur[i]
        let maxDiff = 0
        let sumExcess = 0
        for (let d = 0; d < 8; d++) {
          const ni = (y + TDY[d]) * w + (x + TDX[d])
          const diff = z - cur[ni]
          if (diff > talus) {
            diffs[d] = diff - talus
            sumExcess += diff - talus
            if (diff > maxDiff) maxDiff = diff
          } else {
            diffs[d] = 0
          }
        }
        if (sumExcess <= 0) continue
        const move = strength * (maxDiff - talus) * 0.5
        next[i] -= move
        eroded[i] += move
        const scale = move / sumExcess
        for (let d = 0; d < 8; d++) {
          if (diffs[d] <= 0) continue
          const ni = (y + TDY[d]) * w + (x + TDX[d])
          const share = diffs[d] * scale
          next[ni] += share
          talusAcc[ni] += share
        }
      }
    }
    const tmp = cur
    cur = next
    next = tmp
  }

  for (let i = 0; i < n; i++) cur[i] = minH + cur[i] * span

  return {
    height: cur,
    erosion: normalizeMask(eroded),
    talus: normalizeMask(talusAcc)
  }
}

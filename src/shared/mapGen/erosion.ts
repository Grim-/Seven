import type { GridArea } from '@shared/graphTypes'
import { cellHash } from './noiseOps'

/**
 * Deterministic hydraulic (droplet) and thermal (talus relaxation) erosion over an area of a map. Heights come in
 * spread 0..1 over the whole map's span; each gives the eroded heights plus raw erosion and deposition amounts, which
 * `MaskCeiling` and `scaledMask` turn into 0..1 masks against the whole map.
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

/**
 * The ceiling raw erosion amounts are scaled against: about the 99th percentile of those above 0 over all of a map, so
 * outliers don't crush contrast. It is measured in two goes over the same amounts: `measure` (the highest), then
 * `count` (a 256-bin histogram under it).
 */
export class MaskCeiling {
  private max = 0
  private nonZero = 0
  private readonly bins = new Int32Array(256)

  measure(raw: ArrayLike<number>): void {
    for (let i = 0; i < raw.length; i++) {
      const v = raw[i]
      if (!(v > 0)) continue
      this.nonZero++
      if (v > this.max) this.max = v
    }
  }

  count(raw: ArrayLike<number>): void {
    if (!this.any) return
    const invMax = 255 / this.max
    for (let i = 0; i < raw.length; i++) {
      const v = raw[i]
      if (v > 0) this.bins[Math.min(255, Math.floor(v * invMax))]++
    }
  }

  /** Whether there was anything above 0 (else every mask is 0). */
  get any(): boolean {
    return this.max > 1e-8 && this.nonZero > 0
  }

  /** The ceiling; 0 when there was nothing. */
  ceiling(): number {
    if (!this.any) return 0
    const target = Math.max(1, Math.floor(this.nonZero * 0.99))
    let acc = 0
    for (let b = 0; b < 256; b++) {
      acc += this.bins[b]
      if (acc >= target) return Math.max(1e-8, ((b + 1) / 256) * this.max)
    }
    return Math.max(1e-8, this.max)
  }
}

/** Raw amounts scaled 0..1 against a ceiling (`MaskCeiling`); all 0 when it is 0. */
export function scaledMask(raw: Float32Array, ceiling: number): Float32Array {
  const out = new Float32Array(raw.length)
  if (!(ceiling > 0)) return out
  for (let i = 0; i < raw.length; i++) {
    const v = raw[i] / ceiling
    out[i] = v <= 0 ? 0 : v >= 1 ? 1 : v
  }
  return out
}

/** What erosion gives over an area: heights (spread 0..1), and raw amounts taken away and laid down. */
export interface ErodedArea {
  height: Float32Array
  eroded: Float32Array
  deposited: Float32Array
}

export interface HydraulicErosionOptions {
  droplets: number
  rain: number
  erodeSpeed: number
  depositSpeed: number
  evaporate: number
  radius: number
}

/** The most steps a droplet takes. */
const MAX_STEPS = 48

/** How far from where it falls a droplet can change the ground: its steps, its brush, and the cell past it it lays sediment on. */
export const hydraulicReach = (radius: number) => MAX_STEPS + Math.max(1, Math.min(6, Math.round(radius))) + 2

/** How many droplets fall on all of a map: Droplets, scaled gently with its area against 256×256. */
export function dropletsOver(width: number, height: number, droplets: number): number {
  const areaScale = Math.max(0.08, Math.min(4, (width * height) / (256 * 256)))
  return Math.max(100, Math.min(120000, Math.round(droplets * areaScale)))
}

/**
 * Droplet-based hydraulic erosion (Beyer / Lague) of the droplets falling on one tile of the map: they fall where the
 * tile's own seed says, and run on the heights of `over` (the tile grown by `hydraulicReach`, kept to the map). It gives
 * how much each cell of `over` changed. Tiles are worked on their own, so any part of the map is the sum of its tiles'.
 */
export function hydraulicTile(height: Float32Array, over: GridArea, tile: GridArea, map: { width: number; height: number }, seed: number, total: number, opts: HydraulicErosionOptions): ErodedArea {
  const { width: w, height: h } = map
  const cells = over.columns * over.rows
  const delta = new Float32Array(cells)
  const eroded = new Float32Array(cells)
  const deposited = new Float32Array(cells)
  if (w < 3 || h < 3) return { height: delta, eroded, deposited }
  const ground = new Float32Array(height)
  const radius = Math.max(1, Math.min(6, Math.round(opts.radius)))
  const brushDx: number[] = []
  const brushDy: number[] = []
  const brushW: number[] = []
  let wSum = 0
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const dist = Math.hypot(dx, dy)
      if (dist > radius) continue
      const weight = 1 - dist / (radius + 0.001)
      brushDx.push(dx)
      brushDy.push(dy)
      brushW.push(weight)
      wSum += weight
    }
  }
  for (let k = 0; k < brushW.length; k++) brushW[k] /= wSum || 1

  // The droplets falling on this tile: its share of the map's, where the tile's seed puts them inside it.
  const count = Math.round((total * tile.columns * tile.rows) / (w * h))
  const rand = mulberry32(Math.floor(cellHash(tile.column, tile.row, seed + 19937) * 4294967296))
  const inertia = 0.05
  const minSlope = 0.01
  const capacityFactor = 4
  const gravity = 4
  const rainInit = Math.max(0.05, opts.rain)
  const erodeSpeed = Math.max(0.01, Math.min(1, opts.erodeSpeed))
  const depositSpeed = Math.max(0.01, Math.min(1, opts.depositSpeed))
  const evap = Math.max(0.002, Math.min(0.5, opts.evaporate))
  const ow = over.columns
  const local = (x: number, y: number) => (y - over.row) * ow + x - over.column

  for (let d = 0; d < count; d++) {
    let px = Math.min(w - 2, tile.column + rand() * tile.columns)
    let py = Math.min(h - 2, tile.row + rand() * tile.rows)
    let dx = 0
    let dy = 0
    let speed = 1
    let water = rainInit
    let sed = 0

    for (let step = 0; step < MAX_STEPS; step++) {
      const ix = Math.floor(px)
      const iy = Math.floor(py)
      if (ix < 0 || ix >= w - 1 || iy < 0 || iy >= h - 1) break
      const fx = px - ix
      const fy = py - iy
      const i00 = local(ix, iy)
      const h00 = ground[i00]
      const h10 = ground[i00 + 1]
      const h01 = ground[i00 + ow]
      const h11 = ground[i00 + ow + 1]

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
      const ni00 = local(nix, niy)
      const newH = ground[ni00] * (1 - nfx) * (1 - nfy) + ground[ni00 + 1] * nfx * (1 - nfy) + ground[ni00 + ow] * (1 - nfx) * nfy + ground[ni00 + ow + 1] * nfx * nfy

      const dh = newH - curH
      const cap = Math.max(-dh, minSlope) * speed * water * capacityFactor

      if (sed > cap || dh > 0) {
        const amount = dh > 0 ? Math.min(dh, sed) : (sed - cap) * depositSpeed
        sed -= amount
        const shares: [number, number][] = [
          [i00, (1 - fx) * (1 - fy) * amount],
          [i00 + 1, fx * (1 - fy) * amount],
          [i00 + ow, (1 - fx) * fy * amount],
          [i00 + ow + 1, fx * fy * amount]
        ]
        for (const [i, share] of shares) {
          ground[i] += share
          delta[i] += share
          deposited[i] += share
        }
      } else {
        const amount = Math.min((cap - sed) * erodeSpeed, -dh)
        for (let k = 0; k < brushW.length; k++) {
          const bx = ix + brushDx[k]
          const by = iy + brushDy[k]
          if (bx < 0 || bx >= w || by < 0 || by >= h) continue
          const bi = local(bx, by)
          const taken = Math.min(ground[bi], amount * brushW[k])
          ground[bi] -= taken
          delta[bi] -= taken
          eroded[bi] += taken
          sed += taken
        }
      }

      speed = Math.sqrt(Math.max(0.01, speed * speed - dh * gravity))
      water *= 1 - evap
      px = nx
      py = ny
      if (water < 0.01) break
    }
  }
  return { height: delta, eroded, deposited }
}

export interface ThermalErosionOptions {
  iterations: number
  talus: number
  strength: number
}

const TDX = [-1, 0, 1, -1, 1, -1, 0, 1]
const TDY = [-1, -1, -1, 0, 0, 1, 1, 1]

/** The passes of thermal erosion Iterations asks for. */
export const thermalPasses = (iterations: number) => Math.max(1, Math.min(200, Math.round(iterations)))

/**
 * Iterative talus-angle slope relaxation over `over`: cells on the map's edge never move, and neither do cells on the
 * edge of `over`, so a cell is right once it is more passes than `thermalPasses` in from `over`'s edge.
 */
export function thermalOver(height: Float32Array, over: GridArea, map: { width: number; height: number }, opts: ThermalErosionOptions): ErodedArea {
  const { columns: w, rows: h } = over
  const n = w * h
  let cur = new Float32Array(height)
  let next = new Float32Array(height)
  const eroded = new Float32Array(n)
  const talusAcc = new Float32Array(n)
  if (map.width < 3 || map.height < 3) return { height: cur, eroded, deposited: talusAcc }
  const iters = thermalPasses(opts.iterations)
  const talus = Math.max(0.001, opts.talus)
  const strength = Math.max(0.01, Math.min(1, opts.strength))
  const diffs = new Float32Array(8)
  const y0 = Math.max(1, 1 - over.row)
  const y1 = Math.min(h - 1, map.height - 1 - over.row)
  const x0 = Math.max(1, 1 - over.column)
  const x1 = Math.min(w - 1, map.width - 1 - over.column)

  for (let it = 0; it < iters; it++) {
    next.set(cur)
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const i = y * w + x
        const z = cur[i]
        let maxDiff = 0
        let sumExcess = 0
        for (let d = 0; d < 8; d++) {
          const diff = z - cur[(y + TDY[d]) * w + (x + TDX[d])]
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
  return { height: cur, eroded, deposited: talusAcc }
}

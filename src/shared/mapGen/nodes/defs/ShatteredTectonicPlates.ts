import type { GraphNodeIO, GraphNodeResult, MapInputSpec, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { numIn } from '../io'

type Grid = { width: number; height: number; values: Float32Array }
type Comp = number | Grid

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge0 ? 1 : 0
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1)
  return t * t * (3 - 2 * t)
}

function hash2(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0
  h = (h ^ (h >>> 13)) | 0
  h = Math.imul(h, 1274126177)
  h = h ^ (h >>> 16)
  return (h >>> 0) / 4294967296
}

function valueNoise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10)
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10)

  const a = hash2(ix, iy, seed)
  const b = hash2(ix + 1, iy, seed)
  const c = hash2(ix, iy + 1, seed)
  const d = hash2(ix + 1, iy + 1, seed)

  const top = a + (b - a) * ux
  const bot = c + (d - c) * ux
  return (top + (bot - top) * uy) * 2 - 1
}

function fbm2(x: number, y: number, seed: number): number {
  return valueNoise(x, y, seed) * 0.667 + valueNoise(x * 2.03 + 11.7, y * 2.03 - 5.3, seed + 31) * 0.333
}

function readComp(io: GraphNodeIO, id: string, fallback: number): { ok: boolean; comp: Comp } {
  const v = io.input(id)
  if (v === undefined || v === null) return { ok: true, comp: fallback }
  if (v.kind !== 'number' || !Array.isArray(v.lanes) || v.lanes.length === 0) return { ok: false, comp: fallback }
  return { ok: true, comp: v.lanes[0] as Comp }
}

function sampleComp(comp: Comp, px: number, py: number, width: number, height: number): number {
  if (typeof comp === 'number') return Number.isFinite(comp) ? comp : 0
  if (comp.width > 0 && comp.height > 0) {
    const sx = comp.width === width ? px : Math.min(comp.width - 1, Math.floor((px / width) * comp.width))
    const sy = comp.height === height ? py : Math.min(comp.height - 1, Math.floor((py / height) * comp.height))
    const v = comp.values[sy * comp.width + sx]
    return Number.isFinite(v) ? v : 0
  }
  return 0
}

import { FloatPort, IntPort } from '../ports'

export class ShatteredPlatesNode extends MapNodeDef {
  readonly id = 'shatter_tectonic_plates'
  readonly label = 'Shattered Plates'
  readonly group = 'Map Generators'
  readonly order = 190
  readonly description = 'Generates organic Voronoi plates, uniform fissures, dome heights, and per-plate IDs in one node.'

  readonly inputs: readonly MapInputSpec[] = [
    new FloatPort('cells', 'Plates', { default: 6, hint: 'Approximate number of plates across the longest map edge.' }),
    new FloatPort('crackWidth', 'Crack Width', { default: 0.14, hint: 'Width of fissures between plates; accepts a mask to vary thickness.' }),
    new FloatPort('warp', 'Warp', { default: 0.35, hint: 'Organic distortion applied to plate borders; accepts a mask.' }),
    new FloatPort('softness', 'Edge Softness', { default: 0.08, hint: 'Smooth feathering along crack and plate boundaries.' }),
    new FloatPort('irregularity', 'Irregularity', { default: 0.85, section: 'Settings', hint: 'Blends plates from a regular grid (0) to natural shapes (1).' }),
    new FloatPort('warpScale', 'Warp Detail', { default: 2.5, section: 'Settings', hint: 'Frequency of the organic distortion along fissures.' }),
    new IntPort('seedOffset', 'Seed Offset', { default: 0, span: { min: -9999, max: 9999, step: 1 }, section: 'Settings', hint: 'Shifts the plate layout independently of the map seed.' }),
  ]

  readonly outputs: readonly MapOutputSpec[] = [
    new FloatPort('plates', 'Plates', { hint: 'Solid plate interior mask.' }),
    new FloatPort('cracks', 'Cracks', { hint: 'Uniform-width fissure mask between plates.' }),
    new FloatPort('dome', 'Dome', { hint: 'Smooth height falloff from each plate center to its fissures.' }),
    new FloatPort('plateId', 'Plate ID', { hint: 'Unique flat 0–1 value per plate for biome splitting.' }),
  ]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const width = Math.floor(io.width)
    const height = Math.floor(io.height)
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      io.issue('Map dimensions must be positive numbers.')
      return {}
    }

    const crackIn = readComp(io, 'crackWidth', 0.14)
    const warpIn = readComp(io, 'warp', 0.35)
    if (!crackIn.ok || !warpIn.ok) {
      io.issue('Crack Width and Warp must be numeric values or float fields.')
      return {}
    }

    const cells = numIn(io, 'cells', 6)
    if (!Number.isFinite(cells) || cells <= 0) {
      io.issue('Set Plates to a number greater than 0.')
      return {}
    }

    const softness = clamp(numIn(io, 'softness', 0.08), 0, 1)
    const irregularity = clamp(numIn(io, 'irregularity', 0.85), 0, 1)
    const warpScale = clamp(numIn(io, 'warpScale', 2.5), 0.1, 32)
    const baseSeed = Number.isFinite(io.seed) ? Math.floor(io.seed) : 0
    const seed = (baseSeed + Math.round(numIn(io, 'seedOffset', 0))) | 0

    const total = width * height
    const plates = new Float32Array(total)
    const cracks = new Float32Array(total)
    const dome = new Float32Array(total)
    const plateId = new Float32Array(total)

    const invSpan = cells / Math.max(width, height)
    const halfSoft = softness * 0.25

    for (let py = 0; py < height; py++) {
      const rowOffset = py * width
      for (let px = 0; px < width; px++) {
        const idx = rowOffset + px
        const w = clamp(sampleComp(warpIn.comp, px, py, width, height), 0, 4)
        const cw = clamp(sampleComp(crackIn.comp, px, py, width, height), 0, 1)

        let ux = (px + 0.5) * invSpan
        let uy = (py + 0.5) * invSpan

        if (w > 0) {
          const wx = fbm2(ux * warpScale, uy * warpScale, seed + 101)
          const wy = fbm2(ux * warpScale + 17.3, uy * warpScale - 9.7, seed + 211)
          ux += wx * w * 0.45
          uy += wy * w * 0.45
        }

        const gx = Math.floor(ux)
        const gy = Math.floor(uy)
        const fx = ux - gx
        const fy = uy - gy

        let bestDx = 0
        let bestDy = 0
        let minRx = 0
        let minRy = 0
        let minDistSq = 1e9

        for (let dy = -1; dy <= 1; dy++) {
          const cy = gy + dy
          for (let dx = -1; dx <= 1; dx++) {
            const cx = gx + dx
            const ox = dx + 0.5 + (hash2(cx, cy, seed) - 0.5) * irregularity - fx
            const oy = dy + 0.5 + (hash2(cx, cy, seed + 53) - 0.5) * irregularity - fy
            const dSq = ox * ox + oy * oy
            if (dSq < minDistSq) {
              minDistSq = dSq
              bestDx = dx
              bestDy = dy
              minRx = ox
              minRy = oy
            }
          }
        }

        let edgeDist = 1e9
        for (let dy = -1; dy <= 1; dy++) {
          const cy = gy + dy
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === bestDx && dy === bestDy) continue
            const cx = gx + dx
            const ox = dx + 0.5 + (hash2(cx, cy, seed) - 0.5) * irregularity - fx
            const oy = dy + 0.5 + (hash2(cx, cy, seed + 53) - 0.5) * irregularity - fy
            const bx = ox - minRx
            const by = oy - minRy
            const bLen = Math.hypot(bx, by)
            if (bLen > 1e-6) {
              const d = (0.5 * (minRx + ox) * bx + 0.5 * (minRy + oy) * by) / bLen
              if (d < edgeDist) edgeDist = d
            }
          }
        }
        if (edgeDist < 0) edgeDist = 0

        const halfCrack = cw * 0.5
        const plateVal = smoothstep(halfCrack - halfSoft, halfCrack + halfSoft, edgeDist)
        const domeNorm = clamp((edgeDist - halfCrack) / Math.max(0.001, 0.5 - halfCrack), 0, 1)

        plates[idx] = plateVal
        cracks[idx] = 1 - plateVal
        dome[idx] = domeNorm * (2 - domeNorm)
        plateId[idx] = hash2(gx + bestDx, gy + bestDy, seed + 97)
      }
    }

    return {
      plates: { kind: 'number', type: 'float', lanes: [{ width, height, values: plates }] },
      cracks: { kind: 'number', type: 'float', lanes: [{ width, height, values: cracks }] },
      dome: { kind: 'number', type: 'float', lanes: [{ width, height, values: dome }] },
      plateId: { kind: 'number', type: 'float', lanes: [{ width, height, values: plateId }] },
    }
  }
}

registerMapNode(new ShatteredPlatesNode())

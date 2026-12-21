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
  return top + (bot - top) * uy
}

function fbm(x: number, y: number, octaves: number, seed: number): number {
  let sum = 0
  let amp = 0.5
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += valueNoise(x * freq, y * freq, seed + i * 37) * amp
    norm += amp
    amp *= 0.5
    freq *= 2.04
  }
  return norm > 0 ? sum / norm : 0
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

export class TerracedMesaNode extends MapNodeDef {
  readonly id = 'gen_terraced_mesa'
  readonly label = 'Terraced Mesa'
  readonly group = 'Map Generators'
  readonly order = 192
  readonly description = 'Generates stepped canyon mesas with terraced elevation, steep cliff bands, and flat plateau masks.'

  readonly inputs: readonly MapInputSpec[] = [
    new FloatPort('scale', 'Scale', { default: 3.5, hint: 'Number of major mesa formations across the map.' }),
    new IntPort('steps', 'Terraces', { default: 5, span: { min: 2, max: 16, step: 1 }, hint: 'Number of stepped elevation tiers from canyon floor to summit.' }),
    new FloatPort('sharpness', 'Cliff Sharpness', { default: 0.75, hint: 'Controls cliff steepness from rolling slopes (0) to sheer walls (1).' }),
    new FloatPort('warp', 'Warp', { default: 0.35, hint: 'Bends terrace contours organically; accepts a mask.' }),
    new IntPort('octaves', 'Detail Octaves', { default: 4, span: { min: 1, max: 6, step: 1 }, section: 'Settings', hint: 'Layers of noise detail shaping the plateau edges.' }),
    new IntPort('seedOffset', 'Seed Offset', { default: 0, span: { min: -9999, max: 9999, step: 1 }, section: 'Settings', hint: 'Shifts the mesa pattern independently of the map seed.' }),
  ]

  readonly outputs: readonly MapOutputSpec[] = [
    new FloatPort('height', 'Height', { hint: 'Stepped elevation field from 0 to 1.' }),
    new FloatPort('cliffs', 'Cliffs', { hint: 'Mask highlighting steep drop-offs between terraces.' }),
    new FloatPort('plateaus', 'Plateaus', { hint: 'Mask of flat walkable terrace surfaces.' }),
    new FloatPort('tier', 'Tier Index', { hint: 'Flat 0–1 value per elevation step for biome layering.' }),
  ]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const width = Math.floor(io.width)
    const height = Math.floor(io.height)
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      io.issue('Map dimensions must be positive numbers.')
      return {}
    }

    const warpIn = readComp(io, 'warp', 0.35)
    if (!warpIn.ok) {
      io.issue('Warp must be a numeric value or float field.')
      return {}
    }

    const scale = numIn(io, 'scale', 3.5)
    if (!Number.isFinite(scale) || scale <= 0) {
      io.issue('Set Scale to a number greater than 0.')
      return {}
    }

    const steps = clamp(Math.round(numIn(io, 'steps', 5)), 2, 16)
    const sharpness = clamp(numIn(io, 'sharpness', 0.75), 0, 0.98)
    const octaves = clamp(Math.round(numIn(io, 'octaves', 4)), 1, 6)
    const baseSeed = Number.isFinite(io.seed) ? Math.floor(io.seed) : 0
    const seed = (baseSeed + Math.round(numIn(io, 'seedOffset', 0))) | 0

    const total = width * height
    const outHeight = new Float32Array(total)
    const outCliffs = new Float32Array(total)
    const outPlateaus = new Float32Array(total)
    const outTier = new Float32Array(total)

    const invMaxDim = scale / Math.max(width, height)
    const band = 0.04 + (1 - sharpness) * 0.46

    for (let py = 0; py < height; py++) {
      const rowOffset = py * width
      for (let px = 0; px < width; px++) {
        const idx = rowOffset + px
        let ux = (px + 0.5) * invMaxDim
        let uy = (py + 0.5) * invMaxDim

        const w = clamp(sampleComp(warpIn.comp, px, py, width, height), 0, 3)
        if (w > 0) {
          const wx = fbm(ux * 1.4, uy * 1.4, 2, seed + 101) * 2 - 1
          const wy = fbm(ux * 1.4 + 13.7, uy * 1.4 - 8.3, 2, seed + 211) * 2 - 1
          ux += wx * w * 0.55
          uy += wy * w * 0.55
        }

        // Stretch contrast slightly so full 0..1 range is used across the map
        const raw = clamp((fbm(ux, uy, octaves, seed) - 0.15) / 0.7, 0, 0.9999)
        const scaled = raw * steps
        const tierIdx = Math.floor(scaled)
        const frac = scaled - tierIdx

        const stepBlend = smoothstep(1 - band, 1, frac)
        const terraced = clamp((tierIdx + stepBlend) / steps, 0, 1)
        const cliffVal = 4 * stepBlend * (1 - stepBlend)

        outHeight[idx] = terraced
        outCliffs[idx] = cliffVal
        outPlateaus[idx] = 1 - cliffVal
        outTier[idx] = Math.min(steps - 1, tierIdx) / (steps - 1)
      }
    }

    return {
      height: { kind: 'number', type: 'float', lanes: [{ width, height, values: outHeight }] },
      cliffs: { kind: 'number', type: 'float', lanes: [{ width, height, values: outCliffs }] },
      plateaus: { kind: 'number', type: 'float', lanes: [{ width, height, values: outPlateaus }] },
      tier: { kind: 'number', type: 'float', lanes: [{ width, height, values: outTier }] },
    }
  }
}

registerMapNode(new TerracedMesaNode())

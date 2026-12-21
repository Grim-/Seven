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
  return (
    valueNoise(x, y, seed) * 0.571 +
    valueNoise(x * 2.05 + 7.1, y * 2.05 - 3.9, seed + 29) * 0.286 +
    valueNoise(x * 4.13 - 5.4, y * 4.13 + 9.2, seed + 67) * 0.143
  )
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

export class CalderaCraterNode extends MapNodeDef {
  readonly id = 'gen_caldera_crater'
  readonly label = 'Caldera Crater'
  readonly group = 'Map Generators'
  readonly order = 191
  readonly description = 'Generates a volcanic caldera or impact crater with height, rim, interior basin, and ejecta masks.'

  readonly inputs: readonly MapInputSpec[] = [
    new FloatPort('radius', 'Radius', { default: 0.28, hint: 'Crater radius as a fraction of the shortest map side.' }),
    new FloatPort('rimWidth', 'Rim Width', { default: 0.11, hint: 'Thickness of the raised crater ridge.' }),
    new FloatPort('rimHeight', 'Rim Height', { default: 0.6, hint: 'Elevation boost along the crater rim.' }),
    new FloatPort('basinDepth', 'Basin Depth', { default: 0.4, hint: 'How deeply the interior caldera sinks below ground level.' }),
    new FloatPort('warp', 'Warp', { default: 0.22, hint: 'Organic distortion of the crater ring; accepts a mask.' }),
    new FloatPort('rays', 'Ejecta Rays', { default: 0.4, section: 'Settings', hint: 'Strength of radial debris ridges radiating outside the rim.' }),
    new FloatPort('centerX', 'Center X', { default: 0.5, section: 'Settings', hint: 'Horizontal crater center from 0 (left) to 1 (right).' }),
    new FloatPort('centerY', 'Center Y', { default: 0.5, section: 'Settings', hint: 'Vertical crater center from 0 (top) to 1 (bottom).' }),
    new IntPort('seedOffset', 'Seed Offset', { default: 0, span: { min: -9999, max: 9999, step: 1 }, section: 'Settings', hint: 'Shifts the crater distortion independently of the map seed.' }),
  ]

  readonly outputs: readonly MapOutputSpec[] = [
    new FloatPort('height', 'Height', { hint: 'Combined elevation profile of the crater.' }),
    new FloatPort('rim', 'Rim', { hint: 'Raised ridge ring mask around the caldera.' }),
    new FloatPort('basin', 'Basin', { hint: 'Sunken interior floor mask for lakes or lava.' }),
    new FloatPort('ejecta', 'Ejecta', { hint: 'Outer slope and radial debris ray mask.' }),
  ]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const width = Math.floor(io.width)
    const height = Math.floor(io.height)
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      io.issue('Map dimensions must be positive numbers.')
      return {}
    }

    const warpIn = readComp(io, 'warp', 0.22)
    if (!warpIn.ok) {
      io.issue('Warp must be a numeric value or float field.')
      return {}
    }

    const radius = clamp(numIn(io, 'radius', 0.28), 0.02, 0.95)
    const rimWidth = clamp(numIn(io, 'rimWidth', 0.11), 0.01, 0.5)
    const rimHeight = clamp(numIn(io, 'rimHeight', 0.6), 0, 1)
    const basinDepth = clamp(numIn(io, 'basinDepth', 0.4), 0, 1)
    const rays = clamp(numIn(io, 'rays', 0.4), 0, 1)
    const cx = clamp(numIn(io, 'centerX', 0.5), 0, 1) * width
    const cy = clamp(numIn(io, 'centerY', 0.5), 0, 1) * height
    const baseSeed = Number.isFinite(io.seed) ? Math.floor(io.seed) : 0
    const seed = (baseSeed + Math.round(numIn(io, 'seedOffset', 0))) | 0

    const total = width * height
    const outHeight = new Float32Array(total)
    const outRim = new Float32Array(total)
    const outBasin = new Float32Array(total)
    const outEjecta = new Float32Array(total)

    const invMinDim = 1 / Math.min(width, height)
    const outerReach = Math.max(0.05, rimWidth * 2.6)

    for (let py = 0; py < height; py++) {
      const rowOffset = py * width
      for (let px = 0; px < width; px++) {
        const idx = rowOffset + px
        const dx = (px + 0.5 - cx) * invMinDim
        const dy = (py + 0.5 - cy) * invMinDim
        const baseR = Math.hypot(dx, dy)
        const angle = Math.atan2(dy, dx)

        const w = clamp(sampleComp(warpIn.comp, px, py, width, height), 0, 2)
        const warpNoise = w > 0 ? fbm2(dx * 5.2, dy * 5.2, seed + 17) * w * 0.18 : 0
        const r = Math.max(0, baseR + warpNoise)

        // Raised Gaussian-like rim peaking at r === radius
        const rimDelta = (r - radius) / rimWidth
        const rimVal = Math.exp(-rimDelta * rimDelta * 2.2)

        // Flat-ish sunken interior basin inside the rim
        const basinVal = 1 - smoothstep(radius - rimWidth * 0.75, radius + rimWidth * 0.1, r)

        // Outer slope + angular ejecta rays outside the rim
        const outside = smoothstep(radius - rimWidth * 0.15, radius + rimWidth * 0.35, r)
        const falloff = 1 - smoothstep(radius, radius + outerReach, r)
        const rayNoise = fbm2(Math.cos(angle) * 3.8 + r * 2.0, Math.sin(angle) * 3.8 + r * 2.0, seed + 83) * 0.5 + 0.5
        const ejectaVal = clamp(outside * falloff * (1 - rays + rays * rayNoise * 1.45), 0, 1)

        const h = clamp(0.4 + rimVal * rimHeight + ejectaVal * 0.25 - basinVal * basinDepth, 0, 1)

        outHeight[idx] = h
        outRim[idx] = rimVal
        outBasin[idx] = basinVal
        outEjecta[idx] = ejectaVal
      }
    }

    return {
      height: { kind: 'number', type: 'float', lanes: [{ width, height, values: outHeight }] },
      rim: { kind: 'number', type: 'float', lanes: [{ width, height, values: outRim }] },
      basin: { kind: 'number', type: 'float', lanes: [{ width, height, values: outBasin }] },
      ejecta: { kind: 'number', type: 'float', lanes: [{ width, height, values: outEjecta }] },
    }
  }
}

registerMapNode(new CalderaCraterNode())

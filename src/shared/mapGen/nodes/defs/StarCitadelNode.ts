import type { GraphNodeIO, GraphNodeResult, MapInputSpec, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { numIn } from '../io'

type Grid = { width: number; height: number; values: Float32Array }
type Comp = number | Grid
const TAU = Math.PI * 2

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

export class StarCitadelNode extends MapNodeDef {
  readonly id = 'gen_star_citadel'
  readonly label = 'Star Citadel'
  readonly group = 'Map Generators'
  readonly order = 194
  readonly description = 'Generates a star fortress or walled citadel with walls, courtyard interior, moat, and gate causeways.'

  readonly inputs: readonly MapInputSpec[] = [
    new IntPort('points', 'Bastions', { default: 6, span: { min: 3, max: 12, step: 1 }, hint: 'Number of star bastions or fortress sides.' }),
    new FloatPort('radius', 'Radius', { default: 0.32, hint: 'Base fortress radius as a fraction of the shortest map side.' }),
    new FloatPort('bastionDepth', 'Star Depth', { default: 0.24, hint: 'How sharply bastions protrude (0 = flat polygon, 0.5 = deep star).' }),
    new FloatPort('wallWidth', 'Wall Width', { default: 0.045, hint: 'Thickness of the perimeter curtain walls.' }),
    new FloatPort('moatWidth', 'Moat Width', { default: 0.075, hint: 'Width of the defensive trench outside the walls.' }),
    new IntPort('gates', 'Gates', { default: 4, span: { min: 0, max: 8, step: 1 }, hint: 'Number of evenly spaced gateways and moat bridges.' }),
    new FloatPort('gateWidth', 'Gate Width', { default: 0.055, section: 'Settings', hint: 'Width of each gateway opening and causeway.' }),
    new FloatPort('rotation', 'Rotation', { default: 0, section: 'Settings', hint: 'Rotates the fortress layout in degrees.' }),
    new FloatPort('warp', 'Ruins Warp', { default: 0, section: 'Settings', hint: 'Adds organic weathering to edges for ancient ruins; accepts a mask.' }),
    new IntPort('seedOffset', 'Seed Offset', { default: 0, span: { min: -9999, max: 9999, step: 1 }, section: 'Settings', hint: 'Shifts ruins weathering independently of the map seed.' }),
  ]

  readonly outputs: readonly MapOutputSpec[] = [
    new FloatPort('walls', 'Walls', { hint: 'Perimeter fortification wall mask with gate openings.' }),
    new FloatPort('interior', 'Interior', { hint: 'Protected inner courtyard and keep mask.' }),
    new FloatPort('moat', 'Moat', { hint: 'Defensive trench ring outside the walls, broken by bridges.' }),
    new FloatPort('gates', 'Gates & Bridges', { hint: 'Entryway causeways crossing the moat and walls.' }),
  ]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const width = Math.floor(io.width)
    const height = Math.floor(io.height)
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      io.issue('Map dimensions must be positive numbers.')
      return {}
    }

    const warpIn = readComp(io, 'warp', 0)
    if (!warpIn.ok) {
      io.issue('Ruins Warp must be a numeric value or float field.')
      return {}
    }

    const points = clamp(Math.round(numIn(io, 'points', 6)), 3, 12)
    const radius = clamp(numIn(io, 'radius', 0.32), 0.05, 0.85)
    const bastionDepth = clamp(numIn(io, 'bastionDepth', 0.24), 0, 0.7)
    const wallWidth = clamp(numIn(io, 'wallWidth', 0.045), 0.005, 0.25)
    const moatWidth = clamp(numIn(io, 'moatWidth', 0.075), 0, 0.35)
    const gateCount = clamp(Math.round(numIn(io, 'gates', 4)), 0, 8)
    const gateWidth = clamp(numIn(io, 'gateWidth', 0.055), 0.01, 0.2)
    const rotRad = (numIn(io, 'rotation', 0) * Math.PI) / 180
    const baseSeed = Number.isFinite(io.seed) ? Math.floor(io.seed) : 0
    const seed = (baseSeed + Math.round(numIn(io, 'seedOffset', 0))) | 0

    const total = width * height
    const outWalls = new Float32Array(total)
    const outInterior = new Float32Array(total)
    const outMoat = new Float32Array(total)
    const outGates = new Float32Array(total)

    const cx = width * 0.5
    const cy = height * 0.5
    const minDim = Math.min(width, height)
    const invMinDim = 1 / minDim
    const aa = 1.2 * invMinDim
    const sector = TAU / points
    const halfWall = wallWidth * 0.5
    const halfGate = gateWidth * 0.5

    // Precompute unit vectors for each gate direction
    const gateCos = new Float32Array(gateCount)
    const gateSin = new Float32Array(gateCount)
    for (let g = 0; g < gateCount; g++) {
      // Align gates with curtain wall midpoints (offset by half a sector)
      const a = rotRad + sector * 0.5 + (g * TAU) / Math.max(1, gateCount)
      gateCos[g] = Math.cos(a)
      gateSin[g] = Math.sin(a)
    }

    for (let py = 0; py < height; py++) {
      const rowOffset = py * width
      for (let px = 0; px < width; px++) {
        const idx = rowOffset + px
        const dx = (px + 0.5 - cx) * invMinDim
        const dy = (py + 0.5 - cy) * invMinDim
        const r = Math.hypot(dx, dy)
        const angle = Math.atan2(dy, dx)

        const w = clamp(sampleComp(warpIn.comp, px, py, width, height), 0, 2)
        const jitter = w > 0 ? valueNoise(dx * 12, dy * 12, seed + 13) * w * 0.04 : 0

        // Triangular star profile around the polygon perimeter
        const shifted = (((angle - rotRad) % sector) + sector) % sector
        const local = Math.abs(shifted - sector * 0.5) / (sector * 0.5) // 1 at tips, 0 at curtain midpoints
        const polyCos = Math.cos(shifted - sector * 0.5)
        const flatPolyR = (radius * Math.cos(sector * 0.5)) / Math.max(0.25, polyCos)
        const starR = flatPolyR * (1 - bastionDepth * 0.35 + bastionDepth * local)

        const sd = r + jitter - starR

        const interiorVal = 1 - smoothstep(-halfWall - aa, -halfWall + aa, sd)
        const rawWall =
          smoothstep(-halfWall - aa, -halfWall + aa, sd) * (1 - smoothstep(halfWall - aa, halfWall + aa, sd))
        const rawMoat =
          moatWidth > 0
            ? smoothstep(halfWall - aa, halfWall + aa, sd) *
            (1 - smoothstep(halfWall + moatWidth - aa, halfWall + moatWidth + aa, sd))
            : 0

        let gateMask = 0
        if (gateCount > 0) {
          const inBand =
            smoothstep(-halfWall - 0.02 - aa, -halfWall - 0.02 + aa, sd) *
            (1 - smoothstep(halfWall + moatWidth + 0.02 - aa, halfWall + moatWidth + 0.02 + aa, sd))
          if (inBand > 0) {
            for (let g = 0; g < gateCount; g++) {
              const along = dx * gateCos[g] + dy * gateSin[g]
              if (along <= 0) continue
              const perp = Math.abs(-dx * gateSin[g] + dy * gateCos[g])
              const strip = 1 - smoothstep(halfGate - aa, halfGate + aa, perp)
              if (strip > gateMask) gateMask = strip
            }
            gateMask *= inBand
          }
        }

        outWalls[idx] = clamp(rawWall * (1 - gateMask), 0, 1)
        outInterior[idx] = interiorVal
        outMoat[idx] = clamp(rawMoat * (1 - gateMask), 0, 1)
        outGates[idx] = gateMask
      }
    }

    return {
      walls: { kind: 'number', type: 'float', lanes: [{ width, height, values: outWalls }] },
      interior: { kind: 'number', type: 'float', lanes: [{ width, height, values: outInterior }] },
      moat: { kind: 'number', type: 'float', lanes: [{ width, height, values: outMoat }] },
      gates: { kind: 'number', type: 'float', lanes: [{ width, height, values: outGates }] },
    }
  }
}

registerMapNode(new StarCitadelNode())

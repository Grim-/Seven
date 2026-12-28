import type { GraphNodeIO, GraphNodeResult, MapInputSpec, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { numIn, placeOf } from '../io'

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
    valueNoise(x * 2.04 + 9.3, y * 2.04 - 4.7, seed + 31) * 0.286 +
    valueNoise(x * 4.11 - 6.1, y * 4.11 + 8.5, seed + 73) * 0.143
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

function lowerMapHeight<T extends object>(map: T, carve: Float32Array): T {
  const m = map as Record<string, unknown>
  const clone: Record<string, unknown> = { ...m }

  const subtractArray = (arr: Float32Array | number[]) => {
    const out = arr instanceof Float32Array ? new Float32Array(arr.length) : arr.slice()
    const len = Math.min(out.length, carve.length)
    for (let i = 0; i < len; i++) {
      out[i] = Math.max(0, out[i] - carve[i])
    }
    return out
  }

  if (m.height instanceof Float32Array || Array.isArray(m.height)) {
    clone.height = subtractArray(m.height)
  } else if (m.heights instanceof Float32Array || Array.isArray(m.heights)) {
    clone.heights = subtractArray(m.heights)
  } else if (m.heightMap instanceof Float32Array || Array.isArray(m.heightMap)) {
    clone.heightMap = subtractArray(m.heightMap)
  } else if (Array.isArray(m.cells)) {
    clone.cells = m.cells.map((cell, i) =>
      cell && typeof cell === 'object' && typeof (cell as { height?: unknown }).height === 'number'
        ? { ...cell, height: Math.max(0, (cell as { height: number }).height - (carve[i] ?? 0)) }
        : cell,
    )
  } else if (m.layers && typeof m.layers === 'object') {
    const layers = m.layers as Record<string, unknown>
    if (layers.height instanceof Float32Array || Array.isArray(layers.height)) {
      clone.layers = { ...layers, height: subtractArray(layers.height) }
    }
  }

  return clone as T
}

import { FloatPort, IntPort, mapInPort, mapOutPort, seedOffsetPort } from '../ports'

export class TectonicSplitNode extends MapNodeDef {
  readonly id = 'mod_tectonic_split'
  readonly label = 'Tectonic Split'
  readonly group = 'Terrain & Hydrology'
  readonly order = 291
  readonly description = 'Splits an existing map in two by lowering height along an organic rift, with optional land bridges.'

  readonly inputs: readonly MapInputSpec[] = [
    mapInPort(),
    new FloatPort('angle', 'Angle', { default: 15, span: { min: -180, max: 180, step: 1 }, hint: 'Direction of the split in degrees (0 = vertical, 90 = horizontal).' }),
    new FloatPort('width', 'Width', { default: 0.14, hint: 'Rift width as a fraction of the map; accepts a mask to pinch or widen.' }),
    new FloatPort('depth', 'Depth', { default: 0.65, hint: 'How much height to subtract along the split floor.' }),
    new FloatPort('meander', 'Meander', { default: 0.28, hint: 'Large-scale winding bends along the split line.' }),
    new IntPort('bridges', 'Land Bridges', { default: 0, span: { min: 0, max: 4, step: 1 }, hint: 'Number of raised chokepoint crossings left intact across the split.' }),
    new FloatPort('offset', 'Offset', { default: 0, span: { min: -0.5, max: 0.5, step: 0.01 }, section: 'Settings', hint: 'Shifts the split off-center (-0.5 to 0.5).' }),
    new FloatPort('slope', 'Bank Slope', { default: 0.45, section: 'Settings', hint: 'Wall steepness from sheer chasm cliffs (0) to wide valleys (1).' }),
    new FloatPort('roughness', 'Edge Roughness', { default: 0.35, section: 'Settings', hint: 'Jagged cliff and shoreline detail along both sides of the rift.' }),
    new FloatPort('bridgeWidth', 'Bridge Width', { default: 0.08, section: 'Settings', hint: 'Width of each land-bridge crossing.' }),
    seedOffsetPort(),
  ]

  readonly outputs: readonly MapOutputSpec[] = [
    mapOutPort(),
    new FloatPort('rift', 'Rift Mask', { hint: 'Mask of the lowered channel or strait floor.' }),
    new FloatPort('banks', 'Banks & Cliffs', { hint: 'Sloped cliff or shore bands flanking both sides of the split.' }),
    new FloatPort('sideA', 'Side A', { hint: 'Mask of the first half of the map.' }),
    new FloatPort('sideB', 'Side B', { hint: 'Mask of the second half of the map.' }),
    new FloatPort('carve', 'Height Carve', { hint: 'Raw depth field subtracted from the map height.' }),
  ]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    if (src?.kind !== 'map') {
      io.issue('Wire a Map into Map.')
      return {}
    }

    const width = Math.floor(src.map.width ?? io.width)
    const height = Math.floor(src.map.height ?? io.height)
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      io.issue('Map dimensions must be positive numbers.')
      return {}
    }

    const widthIn = readComp(io, 'width', 0.14)
    if (!widthIn.ok) {
      io.issue('Width must be a numeric value or float field.')
      return {}
    }

    const angleRad = (numIn(io, 'angle', 15) * Math.PI) / 180
    const depth = clamp(numIn(io, 'depth', 0.65), 0, 2)
    const meander = clamp(numIn(io, 'meander', 0.28), 0, 1.5)
    const bridgeCount = clamp(Math.round(numIn(io, 'bridges', 0)), 0, 4)
    const offset = clamp(numIn(io, 'offset', 0), -0.75, 0.75)
    const slope = clamp(numIn(io, 'slope', 0.45), 0.02, 1)
    const roughness = clamp(numIn(io, 'roughness', 0.35), 0, 1.5)
    const bridgeWidth = clamp(numIn(io, 'bridgeWidth', 0.08), 0.01, 0.4)
    const baseSeed = Number.isFinite(io.seed) ? Math.floor(io.seed) : 0
    const seed = (baseSeed + Math.round(numIn(io, 'seedOffset', 0))) | 0

    const total = width * height
    const outCarve = new Float32Array(total)
    const outRift = new Float32Array(total)
    const outBanks = new Float32Array(total)
    const outSideA = new Float32Array(total)
    const outSideB = new Float32Array(total)

    // The rift crosses the whole map; each cell of the part worked out is placed by where it is in it.
    const { column, row, whole } = placeOf(io, width, height)
    const cx = whole.width * 0.5 - column
    const cy = whole.height * 0.5 - row
    const invMinDim = 1 / Math.min(whole.width, whole.height)
    const cosA = Math.cos(angleRad)
    const sinA = Math.sin(angleRad)

    const bridgePos = new Float32Array(bridgeCount)
    for (let b = 0; b < bridgeCount; b++) {
      const t = (b + 1) / (bridgeCount + 1) - 0.5
      const jitter = (hash2(b, 7, seed + 19) - 0.5) * (0.3 / (bridgeCount + 1))
      bridgePos[b] = t * 0.8 + jitter
    }

    const halfBridge = bridgeWidth * 0.5

    for (let py = 0; py < height; py++) {
      const rowOffset = py * width
      for (let px = 0; px < width; px++) {
        const idx = rowOffset + px
        const dx = (px + 0.5 - cx) * invMinDim
        const dy = (py + 0.5 - cy) * invMinDim

        const across = dx * cosA - dy * sinA - offset
        const along = dx * sinA + dy * cosA

        const bend = meander > 0 ? valueNoise(along * 2.1, 0.5, seed + 11) * meander * 0.32 : 0
        const crag = roughness > 0 ? fbm2(dx * 7.5, dy * 7.5, seed + 59) * roughness * 0.065 : 0
        const signedDist = across - bend - crag
        const absDist = Math.abs(signedDist)

        const w = clamp(sampleComp(widthIn.comp, px, py, width, height), 0.01, 0.9)
        const halfW = w * 0.5
        const bankW = Math.max(0.01, halfW * slope * 1.4)

        const rawRift = 1 - smoothstep(halfW - bankW * 0.3, halfW + bankW * 0.7, absDist)
        const rawBanks =
          smoothstep(halfW - bankW * 0.4, halfW + bankW * 0.1, absDist) *
          (1 - smoothstep(halfW + bankW * 0.1, halfW + bankW * 1.1, absDist))

        let bridgeFactor = 0
        for (let b = 0; b < bridgeCount; b++) {
          const dBridge = Math.abs(along - bridgePos[b])
          const bf = 1 - smoothstep(halfBridge * 0.55, halfBridge * 1.35, dBridge)
          if (bf > bridgeFactor) bridgeFactor = bf
        }

        const riftVal = rawRift * (1 - bridgeFactor)
        const bankVal = rawBanks * (1 - bridgeFactor)
        const carveVal = riftVal * depth

        outCarve[idx] = carveVal
        outRift[idx] = riftVal
        outBanks[idx] = bankVal
        outSideA[idx] = signedDist < 0 ? 1 - riftVal : 0
        outSideB[idx] = signedDist >= 0 ? 1 - riftVal : 0
      }
    }

    const splitMap = lowerMapHeight(src.map, outCarve)

    return {
      out: { kind: 'map', map: splitMap },
      rift: { kind: 'number', type: 'float', lanes: [{ width, height, values: outRift }] },
      banks: { kind: 'number', type: 'float', lanes: [{ width, height, values: outBanks }] },
      sideA: { kind: 'number', type: 'float', lanes: [{ width, height, values: outSideA }] },
      sideB: { kind: 'number', type: 'float', lanes: [{ width, height, values: outSideB }] },
      carve: { kind: 'number', type: 'float', lanes: [{ width, height, values: outCarve }] },
    }
  }
}

registerMapNode(new TectonicSplitNode())

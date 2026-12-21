import type {
  GraphNodeIO,
  GraphNodeResult,
  MapInputSpec,
  MapOutputSpec,
} from '@shared/graphTypes'
import { MapNodeDef, registerMapNode } from '@shared/extensions/mapGen/nodes'
import { fieldValue, numIn } from '../io'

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

function srgbToLinear(c: number): number {
  const v = clamp(c, 0, 1)
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)
}

function rgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const lr = srgbToLinear(r)
  const lg = srgbToLinear(g)
  const lb = srgbToLinear(b)

  const l = Math.cbrt(Math.max(0, 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb))
  const m = Math.cbrt(Math.max(0, 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb))
  const s = Math.cbrt(Math.max(0, 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb))

  return [
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s,
  ]
}

function isGrid(v: unknown): v is Grid {
  return typeof v === 'object' && v !== null && 'values' in v && 'width' in v && 'height' in v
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

function scalarLane(lanes: unknown[], idx: number, fallback: number): number {
  const lane = lanes[idx]
  if (typeof lane === 'number' && Number.isFinite(lane)) return lane
  if (isGrid(lane) && lane.values.length > 0 && Number.isFinite(lane.values[0])) return lane.values[0]
  return fallback
}

import { ColorPort, FloatPort } from '../ports'

export class ColorKeyNode extends MapNodeDef {
  readonly id = 'color_key_mask'
  readonly label = 'Color Key'
  readonly group = 'Select & Analyze'
  readonly order = 45
  readonly description =
    'Isolates a color range from an Image or color field in perceptual OKLab space so highlights and shadows of the same material stay grouped.'

  readonly inputs: readonly MapInputSpec[] = [
    new ColorPort('color', 'Color', { hint: 'Source RGBA color field (e.g. from an Image node).' }),
    new ColorPort('target', 'Target Color', { default: [0.35, 0.78, 0.74, 1], hint: 'The color to isolate into a mask.' }),
    new FloatPort('tolerance', 'Tolerance', { default: 0.22, span: { min: 0.01, max: 1, step: 0.01 }, hint: 'How far from Target Color pixels can drift and still match.' }),
    new FloatPort('softness', 'Softness', { default: 0.06, span: { min: 0, max: 0.5, step: 0.01 }, hint: 'Feather width along the edge of the color match.' }),
    new FloatPort('hueFocus', 'Hue Focus', { default: 0.7, span: { min: 0, max: 1, step: 0.05 }, section: 'Settings', hint: 'Higher values ignore brightness differences so light and shadowed parts of one color stay together.' }),
    new FloatPort('keyWhiteBg', 'Key White BG', { default: 0.12, span: { min: 0, max: 0.5, step: 0.01 }, section: 'Settings', hint: 'Cuts out near-white backgrounds (0 disables).' }),
    new FloatPort('minAlpha', 'Min Alpha', { default: 0.1, span: { min: 0, max: 1, step: 0.05 }, section: 'Settings', hint: 'Pixels below this alpha are excluded from the mask.' }),
  ]

  readonly outputs: readonly MapOutputSpec[] = [
    new FloatPort('mask', 'Mask', { hint: '0–1 mask of pixels matching Target Color.' }),
    new FloatPort('shade', 'Shade', { hint: 'Perceptual lightness (0–1) inside the matched mask.' }),
    new FloatPort('outside', 'Outside', { hint: 'Foreground pixels that did not match Target Color.' }),
  ]

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const colorIn = io.input('color')
    if (!colorIn || colorIn.kind !== 'number' || !Array.isArray(colorIn.lanes) || colorIn.lanes.length < 3) {
      io.issue('Connect a Color field to Color.')
      return {}
    }

    const rLane = colorIn.lanes[0] as Comp
    const gLane = colorIn.lanes[1] as Comp
    const bLane = colorIn.lanes[2] as Comp
    const aLane = (colorIn.lanes[3] ?? 1) as Comp

    const width = isGrid(rLane) ? rLane.width : Math.floor(io.width)
    const height = isGrid(rLane) ? rLane.height : Math.floor(io.height)
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
      io.issue('Map or image dimensions must be positive.')
      return {}
    }

    const targetIn = io.input('target')
    const tLanes = targetIn && targetIn.kind === 'number' && Array.isArray(targetIn.lanes) ? targetIn.lanes : []
    const tr = scalarLane(tLanes, 0, 0.35)
    const tg = scalarLane(tLanes, 1, 0.78)
    const tb = scalarLane(tLanes, 2, 0.74)
    const [tL, ta, tbOk] = rgbToOklab(tr, tg, tb)

    const tolerance = clamp(numIn(io, 'tolerance', 0.22), 0.001, 1.5)
    const softness = clamp(numIn(io, 'softness', 0.06), 0, 1)
    const hueFocus = clamp(numIn(io, 'hueFocus', 0.7), 0, 1)
    const keyWhiteBg = clamp(numIn(io, 'keyWhiteBg', 0.12), 0, 1)
    const minAlpha = clamp(numIn(io, 'minAlpha', 0.1), 0, 1)

    // Higher hueFocus reduces lightness influence so lit & shadowed regions of the same hue stay grouped.
    const lumaWeight = 1 - hueFocus * 0.8
    const halfSoft = softness * 0.5

    const total = width * height
    const mask = new Float32Array(total)
    const shade = new Float32Array(total)
    const outside = new Float32Array(total)

    const fastGrid =
      isGrid(rLane) &&
      isGrid(gLane) &&
      isGrid(bLane) &&
      rLane.width === width &&
      rLane.height === height &&
      gLane.width === width &&
      gLane.height === height &&
      bLane.width === width &&
      bLane.height === height
    const fastAlpha = isGrid(aLane) && aLane.width === width && aLane.height === height

    for (let py = 0; py < height; py++) {
      const rowOffset = py * width
      for (let px = 0; px < width; px++) {
        const idx = rowOffset + px
        const r = fastGrid ? rLane.values[idx] : sampleComp(rLane, px, py, width, height)
        const g = fastGrid ? gLane.values[idx] : sampleComp(gLane, px, py, width, height)
        const b = fastGrid ? bLane.values[idx] : sampleComp(bLane, px, py, width, height)
        const a = fastAlpha ? aLane.values[idx] : sampleComp(aLane, px, py, width, height)

        if (a < minAlpha) continue

        const [L, oa, ob] = rgbToOklab(r, g, b)

        let fg = 1
        if (keyWhiteBg > 0) {
          const whiteDist = Math.hypot(1 - L, oa, ob)
          fg = smoothstep(keyWhiteBg * 0.5, keyWhiteBg, whiteDist)
          if (fg <= 0) continue
        }

        const dL = (L - tL) * lumaWeight
        const da = oa - ta
        const db = ob - tbOk
        const dist = Math.hypot(dL, da, db)

        const m = (1 - smoothstep(tolerance - halfSoft, tolerance + halfSoft, dist)) * fg
        mask[idx] = m
        shade[idx] = m * L
        outside[idx] = (1 - m) * fg
      }
    }

    return {
      mask: fieldValue(width, height, mask),
      shade: fieldValue(width, height, shade),
      outside: fieldValue(width, height, outside),
    }
  }
}

registerMapNode(new ColorKeyNode())

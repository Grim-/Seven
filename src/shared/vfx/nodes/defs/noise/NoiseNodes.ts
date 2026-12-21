import type { ExtensionParamField } from '../../../../extensions/paramSchema'
import { registerVfxNode, VfxNodeDef, type VfxNodeIO } from '../../../../extensions/vfx/nodes'
import { numberValue, type GraphNodeResult, type MapInputSpec, type MapOutputSpec } from '../../../../graphTypes'
import { FloatInPort, FloatOutPort, IntInPort, Vec2InPort, Vec2OutPort } from '../../../ports'

const numAt = (io: VfxNodeIO, id: string, idx: number, fb: number): number => {
  const v = io.input(id)
  return v?.kind === 'number' && typeof v.lanes[idx] === 'number' && Number.isFinite(v.lanes[idx]) ? (v.lanes[idx] as number) : fb
}

/** Deterministic 2D hash in [0, 1). */
function hash2(ix: number, iy: number, seed: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

/** 2D gradient (Perlin-style) noise returning roughly [-1, 1]. */
function gradNoise2(x: number, y: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = x - ix
  const fy = y - iy
  const u = fade(fx)
  const v = fade(fy)

  const grad = (cx: number, cy: number, dx: number, dy: number) => {
    const a = hash2(cx, cy, seed) * Math.PI * 2
    return Math.cos(a) * dx + Math.sin(a) * dy
  }

  const n00 = grad(ix, iy, fx, fy)
  const n10 = grad(ix + 1, iy, fx - 1, fy)
  const n01 = grad(ix, iy + 1, fx, fy - 1)
  const n11 = grad(ix + 1, iy + 1, fx - 1, fy - 1)
  return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v)
}

function fbm2(x: number, y: number, seed: number, octaves: number, mode: string): number {
  let sx = x
  let sy = y
  if (mode === 'warped') {
    const wx = gradNoise2(x * 0.7 + 13.1, y * 0.7 - 7.3, seed + 17)
    const wy = gradNoise2(x * 0.7 - 5.9, y * 0.7 + 19.7, seed + 31)
    sx += wx * 1.15
    sy += wy * 1.15
  }
  let amp = 0.5
  let freq = 1
  let sum = 0
  let norm = 0
  const oct = Math.max(1, Math.min(8, Math.round(octaves)))
  for (let i = 0; i < oct; i++) {
    let n = gradNoise2(sx * freq, sy * freq, seed + i * 101)
    if (mode === 'ridged') n = 1 - Math.abs(n)
    else if (mode === 'billow') n = Math.abs(n)
    else n = n * 0.5 + 0.5
    sum += n * amp
    norm += amp
    freq *= 2
    amp *= 0.5
  }
  return norm > 0 ? Math.max(0, Math.min(1, sum / norm)) : 0.5
}

/** Multi-mode fractal noise (Perlin, Ridged, Billow, Domain-Warped) outputting Float and Vector2. */
export class VfxNoiseNode extends VfxNodeDef {
  readonly id = 'vfx_noise'
  readonly label = 'Noise'
  readonly group = 'Noise & Random'
  readonly icon = 'Waves'
  readonly tone = 'ok' as const
  readonly order = 10
  readonly description = 'Fractal 2D noise (Perlin, Ridged, Billow, Warped) outputting a Float and Vector2'
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'choice',
      id: 'mode',
      label: 'Mode',
      default: 'perlin',
      options: [
        { value: 'perlin', label: 'Perlin' },
        { value: 'ridged', label: 'Ridged' },
        { value: 'billow', label: 'Billow' },
        { value: 'warped', label: 'Warped' }
      ]
    }
  ]
  readonly inputs: readonly MapInputSpec[] = [
    new Vec2InPort('position', 'Position', [0, 0]),
    new FloatInPort('scale', 'Scale', 1, { span: { min: 0.01, max: 100, step: 0.1 } }),
    new IntInPort('octaves', 'Octaves', 3, { span: { min: 1, max: 8, step: 1 }, section: 'Settings' }),
    new FloatInPort('min', 'Min', 0, { section: 'Settings' }),
    new FloatInPort('max', 'Max', 1, { section: 'Settings' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new FloatOutPort('value', 'Value'),
    new Vec2OutPort('vec2', 'Vector2')
  ]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const mode = String(io.param('mode') ?? 'perlin')
    const px = numAt(io, 'position', 0, 0)
    const py = numAt(io, 'position', 1, 0)
    const scale = Math.max(0.0001, numAt(io, 'scale', 0, 1))
    const octaves = numAt(io, 'octaves', 0, 3)
    const lo = numAt(io, 'min', 0, 0)
    const hi = numAt(io, 'max', 0, 1)

    const n1 = fbm2(px * scale, py * scale, io.seed, octaves, mode)
    const n2 = fbm2(px * scale + 37.3, py * scale - 19.1, io.seed + 997, octaves, mode)
    return {
      value: numberValue('float', [lerp(lo, hi, n1)]),
      vec2: numberValue('vec2', [lerp(lo, hi, n1), lerp(lo, hi, n2)])
    }
  }
}

/** Worley / Voronoi cellular noise outputting F1, F2, Edge, Cell ID, and Offset Vector2. */
export class VfxWorleyNoiseNode extends VfxNodeDef {
  readonly id = 'vfx_noise_worley'
  readonly label = 'Worley Noise'
  readonly group = 'Noise & Random'
  readonly icon = 'Hexagon'
  readonly tone = 'ok' as const
  readonly order = 12
  readonly description = 'Cellular Worley/Voronoi noise outputting F1, F2, Edge, Cell ID, and Offset Vector2'
  readonly inputs: readonly MapInputSpec[] = [
    new Vec2InPort('position', 'Position', [0, 0]),
    new FloatInPort('scale', 'Scale', 1, { span: { min: 0.01, max: 100, step: 0.1 } }),
    new FloatInPort('jitter', 'Jitter', 1, { span: { min: 0, max: 1, step: 0.05 }, section: 'Settings' }),
    new FloatInPort('min', 'Min', 0, { section: 'Settings' }),
    new FloatInPort('max', 'Max', 1, { section: 'Settings' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new FloatOutPort('f1', 'F1'),
    new FloatOutPort('f2', 'F2'),
    new FloatOutPort('edge', 'Edge'),
    new FloatOutPort('cellId', 'Cell ID'),
    new Vec2OutPort('offset', 'Offset')
  ]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const px = numAt(io, 'position', 0, 0) * Math.max(0.0001, numAt(io, 'scale', 0, 1))
    const py = numAt(io, 'position', 1, 0) * Math.max(0.0001, numAt(io, 'scale', 0, 1))
    const jitter = Math.max(0, Math.min(1, numAt(io, 'jitter', 0, 1)))
    const lo = numAt(io, 'min', 0, 0)
    const hi = numAt(io, 'max', 0, 1)

    const cx = Math.floor(px)
    const cy = Math.floor(py)
    let d1 = Infinity
    let d2 = Infinity
    let bestDx = 0
    let bestDy = 0
    let bestId = 0

    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const nx = cx + ox
        const ny = cy + oy
        const jx = 0.5 + (hash2(nx, ny, io.seed) - 0.5) * jitter
        const jy = 0.5 + (hash2(nx, ny, io.seed + 541) - 0.5) * jitter
        const dx = nx + jx - px
        const dy = ny + jy - py
        const dist = Math.hypot(dx, dy)
        if (dist < d1) {
          d2 = d1
          d1 = dist
          bestDx = dx
          bestDy = dy
          bestId = hash2(nx, ny, io.seed + 1223)
        } else if (dist < d2) {
          d2 = dist
        }
      }
    }

    const f1 = Math.min(1, d1)
    const f2 = Math.min(1, d2)
    const edge = Math.max(0, Math.min(1, f2 - f1))
    return {
      f1: numberValue('float', [lerp(lo, hi, f1)]),
      f2: numberValue('float', [lerp(lo, hi, f2)]),
      edge: numberValue('float', [lerp(lo, hi, edge)]),
      cellId: numberValue('float', [bestId]),
      offset: numberValue('vec2', [bestDx * (hi - lo), bestDy * (hi - lo)])
    }
  }
}

/** Periodic wave oscillator (Sine, Triangle, Saw, Square) outputting Float and circular Vector2. */
export class VfxWaveNode extends VfxNodeDef {
  readonly id = 'vfx_wave'
  readonly label = 'Wave'
  readonly group = 'Noise & Random'
  readonly icon = 'Activity'
  readonly tone = 'cyan' as const
  readonly order = 14
  readonly description = 'Periodic wave (Sine, Triangle, Saw, Square) outputting a Float and circular Vector2'
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'choice',
      id: 'shape',
      label: 'Wave',
      default: 'sine',
      options: [
        { value: 'sine', label: 'Sine' },
        { value: 'triangle', label: 'Triangle' },
        { value: 'saw', label: 'Sawtooth' },
        { value: 'square', label: 'Square' }
      ]
    }
  ]
  readonly inputs: readonly MapInputSpec[] = [
    new FloatInPort('phase', 'Phase', 0, { span: { min: -10, max: 10, step: 0.05 } }),
    new FloatInPort('frequency', 'Frequency', 1, { span: { min: 0.05, max: 20, step: 0.1 } }),
    new FloatInPort('min', 'Min', 0, { section: 'Settings' }),
    new FloatInPort('max', 'Max', 1, { section: 'Settings' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [
    new FloatOutPort('value', 'Value'),
    new Vec2OutPort('vec2', 'Vector2')
  ]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const shape = String(io.param('shape') ?? 'sine')
    const t = numAt(io, 'phase', 0, 0) * numAt(io, 'frequency', 0, 1)
    const frac = ((t % 1) + 1) % 1
    const lo = numAt(io, 'min', 0, 0)
    const hi = numAt(io, 'max', 0, 1)

    let norm = 0.5
    if (shape === 'triangle') norm = 1 - Math.abs(frac * 2 - 1)
    else if (shape === 'saw') norm = frac
    else if (shape === 'square') norm = frac < 0.5 ? 1 : 0
    else norm = Math.sin(t * Math.PI * 2) * 0.5 + 0.5

    const amp = (hi - lo) * 0.5
    const mid = (hi + lo) * 0.5
    const rad = t * Math.PI * 2
    return {
      value: numberValue('float', [lerp(lo, hi, norm)]),
      vec2: numberValue('vec2', [mid + Math.cos(rad) * amp, mid + Math.sin(rad) * amp])
    }
  }
}

for (const node of [new VfxNoiseNode(), new VfxWorleyNoiseNode(), new VfxWaveNode()]) {
  registerVfxNode(node, 'builtin')
}

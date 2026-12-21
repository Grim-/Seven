import type { ExtensionParamField } from '../../../../extensions/paramSchema'
import { registerVfxNode, VfxNodeDef, type VfxNodeIO } from '../../../../extensions/vfx/nodes'
import { numberValue, type GraphNodeResult, type MapInputSpec, type MapOutputSpec } from '../../../../graphTypes'
import { ColorOutPort, FloatInPort, FloatOutPort, GradientInPort, Vec2InPort, Vec2OutPort } from '../../../ports'

/** Deterministic Mulberry32 PRNG keyed by graph seed + nodeId hash. */
function rngOf(seed: number, salt: string): () => number {
  let h = seed | 0
  for (let i = 0; i < salt.length; i++) h = Math.imul(h ^ salt.charCodeAt(i), 0x45d9f3b)
  let a = h >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const numAt = (io: VfxNodeIO, id: string, idx: number, fb: number): number => {
  const v = io.input(id)
  return v?.kind === 'number' && typeof v.lanes[idx] === 'number' && Number.isFinite(v.lanes[idx]) ? (v.lanes[idx] as number) : fb
}

export class VfxRandomFloatNode extends VfxNodeDef {
  readonly id = 'vfx_random_float'
  readonly label = 'Random Float'
  readonly group = 'Noise & Random'
  readonly icon = 'Dices'
  readonly tone = 'ok' as const
  readonly order = 10
  readonly description = 'Seeded random float between Min and Max'
  readonly inputs: readonly MapInputSpec[] = [new FloatInPort('min', 'Min', 0), new FloatInPort('max', 'Max', 100)]
  readonly outputs: readonly MapOutputSpec[] = [new FloatOutPort('value', 'Value')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const lo = numAt(io, 'min', 0, 0)
    const hi = numAt(io, 'max', 0, 100)
    const r = rngOf(io.seed, io.nodeId)()
    return { value: numberValue('float', [lo + (hi - lo) * r]) }
  }
}

export class VfxRandomVec2Node extends VfxNodeDef {
  readonly id = 'vfx_random_vec2'
  readonly label = 'Random Vector2'
  readonly group = 'Noise & Random'
  readonly icon = 'Dices'
  readonly tone = 'cyan' as const
  readonly order = 20
  readonly description = 'Seeded random 2D vector in a box or circle'
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'choice',
      id: 'mode',
      label: 'Distribution',
      default: 'box',
      options: [
        { value: 'box', label: 'Box (Min..Max)' },
        { value: 'circle', label: 'Circle (Radius)' },
        { value: 'ring', label: 'Unit Direction × Radius' }
      ]
    }
  ]
  readonly inputs: readonly MapInputSpec[] = [
    new Vec2InPort('min', 'Min', [-100, -100]),
    new Vec2InPort('max', 'Max', [100, 100]),
    new FloatInPort('radius', 'Radius', 100, { section: 'Settings' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new Vec2OutPort('value', 'Vector2')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const rng = rngOf(io.seed, io.nodeId)
    const mode = String(io.param('mode') ?? 'box')
    if (mode === 'circle' || mode === 'ring') {
      const angle = rng() * Math.PI * 2
      const rad = numAt(io, 'radius', 0, 100) * (mode === 'ring' ? 1 : Math.sqrt(rng()))
      return { value: numberValue('vec2', [Math.cos(angle) * rad, Math.sin(angle) * rad]) }
    }
    const x0 = numAt(io, 'min', 0, -100)
    const y0 = numAt(io, 'min', 1, -100)
    const x1 = numAt(io, 'max', 0, 100)
    const y1 = numAt(io, 'max', 1, 100)
    return { value: numberValue('vec2', [x0 + (x1 - x0) * rng(), y0 + (y1 - y0) * rng()]) }
  }
}

export class VfxRandomColorNode extends VfxNodeDef {
  readonly id = 'vfx_random_color'
  readonly label = 'Random Color'
  readonly group = 'Noise & Random'
  readonly icon = 'Palette'
  readonly tone = 'purple' as const
  readonly order = 30
  readonly description = 'Picks a seeded random color stop from a Gradient'
  readonly inputs: readonly MapInputSpec[] = [new GradientInPort('gradient', 'Gradient')]
  readonly outputs: readonly MapOutputSpec[] = [new ColorOutPort('color', 'Color')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const grad = io.input('gradient')
    const stops = grad?.kind === 'gradient' && grad.stops.length ? grad.stops : [{ t: 0, color: 'accent', alpha: 1 }]
    const idx = Math.floor(rngOf(io.seed, io.nodeId)() * stops.length)
    return { color: { kind: 'vfxColor', color: stops[Math.min(stops.length - 1, idx)].color } }
  }
}

for (const node of [new VfxRandomFloatNode(), new VfxRandomVec2Node(), new VfxRandomColorNode()]) {
  registerVfxNode(node, 'builtin')
}

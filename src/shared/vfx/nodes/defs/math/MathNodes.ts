import type { ExtensionParamField } from '../../../../extensions/paramSchema'
import { registerVfxNode, VfxNodeDef, type VfxNodeIO } from '../../../../extensions/vfx/nodes'
import { numberValue, type GraphNodeResult, type MapInputSpec, type MapOutputSpec } from '../../../../graphTypes'
import { BoolInPort, FloatInPort, FloatOutPort, Vec2InPort, Vec2OutPort } from '../../../ports'

const numAt = (io: VfxNodeIO, id: string, idx: number, fb: number): number => {
  const v = io.input(id)
  return v?.kind === 'number' && typeof v.lanes[idx] === 'number' && Number.isFinite(v.lanes[idx]) ? (v.lanes[idx] as number) : fb
}

const SCALAR_OPS: Record<string, (a: number, b: number) => number> = {
  add: (a, b) => a + b,
  sub: (a, b) => a - b,
  mul: (a, b) => a * b,
  div: (a, b) => (Math.abs(b) > 1e-6 ? a / b : 0),
  min: (a, b) => Math.min(a, b),
  max: (a, b) => Math.max(a, b),
  pow: (a, b) => Math.pow(a, b)
}

export class VfxMathNode extends VfxNodeDef {
  readonly id = 'vfx_math'
  readonly label = 'Math'
  readonly group = 'Values & Math'
  readonly subgroup = 'Math'
  readonly icon = 'Calculator'
  readonly tone = 'default' as const
  readonly order = 30
  readonly description = 'Scalar math operation on A and B'
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'choice',
      id: 'op',
      label: 'Operation',
      default: 'add',
      options: [
        { value: 'add', label: 'Add (A + B)' },
        { value: 'sub', label: 'Subtract (A − B)' },
        { value: 'mul', label: 'Multiply (A × B)' },
        { value: 'div', label: 'Divide (A ÷ B)' },
        { value: 'min', label: 'Min' },
        { value: 'max', label: 'Max' },
        { value: 'pow', label: 'Power (A ^ B)' }
      ]
    }
  ]
  readonly inputs: readonly MapInputSpec[] = [new FloatInPort('a', 'A', 0), new FloatInPort('b', 'B', 1)]
  readonly outputs: readonly MapOutputSpec[] = [new FloatOutPort('result', 'Result')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const op = String(io.param('op') ?? 'add')
    const fn = SCALAR_OPS[op] ?? SCALAR_OPS.add
    const res = fn(numAt(io, 'a', 0, 0), numAt(io, 'b', 0, 1))
    return { result: numberValue('float', [Number.isFinite(res) ? res : 0]) }
  }
}

export class VfxLerpNode extends VfxNodeDef {
  readonly id = 'vfx_lerp'
  readonly label = 'Blend (Lerp)'
  readonly group = 'Values & Math'
  readonly subgroup = 'Math'
  readonly icon = 'SlidersHorizontal'
  readonly tone = 'default' as const
  readonly order = 32
  readonly description = 'Smoothly blends between From and To by Mix (0 = From, 1 = To)'
  readonly inputs: readonly MapInputSpec[] = [
    new FloatInPort('a', 'From', 0),
    new FloatInPort('b', 'To', 100),
    new FloatInPort('t', 'Mix', 0.5, { span: { min: 0, max: 1, step: 0.01 }, hint: '0 gives From, 1 gives To, 0.5 gives halfway' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new FloatOutPort('result', 'Result')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const a = numAt(io, 'a', 0, 0)
    const b = numAt(io, 'b', 0, 100)
    const t = numAt(io, 't', 0, 0.5)
    return { result: numberValue('float', [a + (b - a) * t]) }
  }
}

export class VfxRemapNode extends VfxNodeDef {
  readonly id = 'vfx_remap'
  readonly label = 'Remap'
  readonly group = 'Values & Math'
  readonly subgroup = 'Math'
  readonly icon = 'ArrowLeftRight'
  readonly tone = 'default' as const
  readonly order = 34
  readonly description = 'Remaps a number from [In Min..In Max] to [Out Min..Out Max]'
  readonly inputs: readonly MapInputSpec[] = [
    new FloatInPort('value', 'Value', 0.5),
    new FloatInPort('inMin', 'In Min', 0, { section: 'Settings' }),
    new FloatInPort('inMax', 'In Max', 1, { section: 'Settings' }),
    new FloatInPort('outMin', 'Out Min', 0, { section: 'Settings' }),
    new FloatInPort('outMax', 'Out Max', 100, { section: 'Settings' }),
    new BoolInPort('clamp', 'Clamp', true, { section: 'Settings' })
  ]
  readonly outputs: readonly MapOutputSpec[] = [new FloatOutPort('result', 'Result')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const v = numAt(io, 'value', 0, 0.5)
    const inMin = numAt(io, 'inMin', 0, 0)
    const inMax = numAt(io, 'inMax', 0, 1)
    const outMin = numAt(io, 'outMin', 0, 0)
    const outMax = numAt(io, 'outMax', 0, 100)
    const clamp = numAt(io, 'clamp', 0, 1) !== 0
    const span = inMax - inMin
    let t = Math.abs(span) > 1e-6 ? (v - inMin) / span : 0
    if (clamp) t = Math.max(0, Math.min(1, t))
    return { result: numberValue('float', [outMin + (outMax - outMin) * t]) }
  }
}

export class VfxClampNode extends VfxNodeDef {
  readonly id = 'vfx_clamp'
  readonly label = 'Clamp'
  readonly group = 'Values & Math'
  readonly subgroup = 'Math'
  readonly icon = 'Minimize2'
  readonly tone = 'default' as const
  readonly order = 36
  readonly description = 'Clamps a value between Min and Max'
  readonly inputs: readonly MapInputSpec[] = [
    new FloatInPort('value', 'Value', 0.5),
    new FloatInPort('min', 'Min', 0),
    new FloatInPort('max', 'Max', 1)
  ]
  readonly outputs: readonly MapOutputSpec[] = [new FloatOutPort('result', 'Result')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const v = numAt(io, 'value', 0, 0.5)
    const lo = numAt(io, 'min', 0, 0)
    const hi = numAt(io, 'max', 0, 1)
    return { result: numberValue('float', [Math.max(lo, Math.min(hi, v))]) }
  }
}

export class VfxVec2ComposeNode extends VfxNodeDef {
  readonly id = 'vfx_vec2_compose'
  readonly label = 'Make 2D Point'
  readonly group = 'Values & Math'
  readonly subgroup = '2D Points'
  readonly icon = 'Move'
  readonly tone = 'cyan' as const
  readonly order = 40
  readonly description = 'Combines X and Y numbers into a 2D Point'
  readonly inputs: readonly MapInputSpec[] = [new FloatInPort('x', 'X', 0), new FloatInPort('y', 'Y', 0)]
  readonly outputs: readonly MapOutputSpec[] = [new Vec2OutPort('vec', 'Point')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    return { vec: numberValue('vec2', [numAt(io, 'x', 0, 0), numAt(io, 'y', 0, 0)]) }
  }
}

export class VfxVec2SplitNode extends VfxNodeDef {
  readonly id = 'vfx_vec2_split'
  readonly label = 'Split 2D Point'
  readonly group = 'Values & Math'
  readonly subgroup = '2D Points'
  readonly icon = 'Split'
  readonly tone = 'cyan' as const
  readonly order = 42
  readonly description = 'Splits a 2D Point into X, Y, Length, and Angle (°)'
  readonly inputs: readonly MapInputSpec[] = [new Vec2InPort('vec', 'Point', [0, 0])]
  readonly outputs: readonly MapOutputSpec[] = [
    new FloatOutPort('x', 'X'),
    new FloatOutPort('y', 'Y'),
    new FloatOutPort('length', 'Length'),
    new FloatOutPort('angleDeg', 'Angle (°)')
  ]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const x = numAt(io, 'vec', 0, 0)
    const y = numAt(io, 'vec', 1, 0)
    return {
      x: numberValue('float', [x]),
      y: numberValue('float', [y]),
      length: numberValue('float', [Math.hypot(x, y)]),
      angleDeg: numberValue('float', [(Math.atan2(y, x) * 180) / Math.PI])
    }
  }
}

const VEC2_OPS: Record<string, (ax: number, ay: number, bx: number, by: number, s: number) => [number, number]> = {
  add: (ax, ay, bx, by) => [ax + bx, ay + by],
  sub: (ax, ay, bx, by) => [ax - bx, ay - by],
  scale: (ax, ay, _bx, _by, s) => [ax * s, ay * s],
  rotate: (ax, ay, _bx, _by, deg) => {
    const rad = (deg * Math.PI) / 180
    const c = Math.cos(rad)
    const sn = Math.sin(rad)
    return [ax * c - ay * sn, ax * sn + ay * c]
  },
  normalize: (ax, ay) => {
    const len = Math.hypot(ax, ay)
    return len > 1e-6 ? [ax / len, ay / len] : [0, 0]
  },
  negate: (ax, ay) => [-ax, -ay]
}

export class VfxVec2MathNode extends VfxNodeDef {
  readonly id = 'vfx_vec2_math'
  readonly label = 'Vector2 Math'
  readonly group = 'Values & Math'
  readonly subgroup = 'Vector2'
  readonly icon = 'Compass'
  readonly tone = 'cyan' as const
  readonly order = 44
  readonly description = 'Vector2 operations: add, subtract, scale, rotate (degrees), normalize, negate'
  readonly params: readonly ExtensionParamField[] = [
    {
      kind: 'choice',
      id: 'op',
      label: 'Operation',
      default: 'add',
      options: [
        { value: 'add', label: 'Add (A + B)' },
        { value: 'sub', label: 'Subtract (A − B)' },
        { value: 'scale', label: 'Scale (A × Scalar)' },
        { value: 'rotate', label: 'Rotate (A by Scalar°)' },
        { value: 'normalize', label: 'Normalize' },
        { value: 'negate', label: 'Negate (−A)' }
      ]
    }
  ]
  readonly inputs: readonly MapInputSpec[] = [
    new Vec2InPort('a', 'A', [0, 0]),
    new Vec2InPort('b', 'B', [0, 0]),
    new FloatInPort('scalar', 'Scalar / °', 1)
  ]
  readonly outputs: readonly MapOutputSpec[] = [new Vec2OutPort('result', 'Result')]

  evaluate(io: VfxNodeIO): GraphNodeResult {
    const op = String(io.param('op') ?? 'add')
    const fn = VEC2_OPS[op] ?? VEC2_OPS.add
    const [x, y] = fn(numAt(io, 'a', 0, 0), numAt(io, 'a', 1, 0), numAt(io, 'b', 0, 0), numAt(io, 'b', 1, 0), numAt(io, 'scalar', 0, 1))
    return { result: numberValue('vec2', [x, y]) }
  }
}

for (const node of [
  new VfxMathNode(),
  new VfxLerpNode(),
  new VfxRemapNode(),
  new VfxClampNode(),
  new VfxVec2ComposeNode(),
  new VfxVec2SplitNode(),
  new VfxVec2MathNode()
]) {
  registerVfxNode(node, 'builtin')
}

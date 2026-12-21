import {
  LogicNodeDef,
  dataIn,
  dataOut,
  registerLogicNode,
  type LogicNodeIO
} from '../../../../extensions/logicBoards/nodes'
import { compAt, numberValue, type GraphNodeResult, type GraphValue } from '../../../../graphTypes'

const num = (v: GraphValue | null, fallback = 0, lane = 0): number =>
  v?.kind === 'number' && v.lanes[lane] !== undefined ? compAt(v.lanes[lane], 0, 1) : fallback

const bool = (v: GraphValue | null, fallback = false): boolean =>
  v?.kind === 'number' && v.lanes[0] !== undefined ? compAt(v.lanes[0], 0, 1) > 0 : fallback

const str = (v: GraphValue | null, fallback = ''): string =>
  v?.kind === 'string' ? v.value : v?.kind === 'ref' ? v.id : fallback

class BinaryMathNode extends LogicNodeDef {
  readonly id: string
  readonly label: string
  readonly group = 'Math & Random'
  readonly subgroup = 'Arithmetic'
  readonly icon = 'Calculator'
  readonly tone = 'cyan' as const
  readonly description: string
  readonly order: number
  readonly inputs
  readonly outputs = [dataOut('result', 'Result', 'float')]
  private readonly op: (a: number, b: number) => number

  constructor(id: string, label: string, description: string, order: number, defaultB: number, op: (a: number, b: number) => number) {
    super()
    this.id = id
    this.label = label
    this.description = description
    this.order = order
    this.op = op
    this.inputs = [
      dataIn('a', 'A', 'float', { default: numberValue('float', [0]), span: { min: -1000, max: 1000, step: 0.1 } }),
      dataIn('b', 'B', 'float', { default: numberValue('float', [defaultB]), span: { min: -1000, max: 1000, step: 0.1 } })
    ]
  }

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const res = this.op(num(io.input('a'), 0), num(io.input('b'), 0))
    return { result: numberValue('float', [Number.isFinite(res) ? res : 0]) }
  }
}

class ClampNode extends LogicNodeDef {
  readonly id = 'logic_clamp'
  readonly label = 'Clamp'
  readonly group = 'Math & Random'
  readonly subgroup = 'Arithmetic'
  readonly icon = 'Sliders'
  readonly tone = 'cyan' as const
  readonly description = 'Constrain a number between Min and Max.'
  readonly order = 210
  readonly inputs = [
    dataIn('value', 'Value', 'float', { default: numberValue('float', [0]) }),
    dataIn('min', 'Min', 'float', { default: numberValue('float', [0]) }),
    dataIn('max', 'Max', 'float', { default: numberValue('float', [100]) })
  ]
  readonly outputs = [dataOut('result', 'Result', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const v = num(io.input('value'), 0)
    const lo = num(io.input('min'), 0)
    const hi = num(io.input('max'), 100)
    return { result: numberValue('float', [Math.max(Math.min(lo, hi), Math.min(Math.max(lo, hi), v))]) }
  }
}

class LerpNode extends LogicNodeDef {
  readonly id = 'logic_lerp'
  readonly label = 'Lerp'
  readonly group = 'Math & Random'
  readonly subgroup = 'Arithmetic'
  readonly icon = 'TrendingUp'
  readonly tone = 'cyan' as const
  readonly description = 'Linearly interpolate from A to B by T (0..1).'
  readonly order = 211
  readonly inputs = [
    dataIn('a', 'A', 'float', { default: numberValue('float', [0]) }),
    dataIn('b', 'B', 'float', { default: numberValue('float', [10]) }),
    dataIn('t', 'T', 'float', { default: numberValue('float', [0.5]), span: { min: 0, max: 1, step: 0.01 } })
  ]
  readonly outputs = [dataOut('result', 'Result', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const a = num(io.input('a'), 0)
    const b = num(io.input('b'), 10)
    const t = num(io.input('t'), 0.5)
    return { result: numberValue('float', [a + (b - a) * t]) }
  }
}

class RandomFloatNode extends LogicNodeDef {
  readonly id = 'logic_random_float'
  readonly label = 'Random Float'
  readonly group = 'Math & Random'
  readonly subgroup = 'Random & Dice'
  readonly icon = 'Dices'
  readonly tone = 'cyan' as const
  readonly description = 'Generate a random decimal between Min and Max.'
  readonly order = 220
  readonly inputs = [
    dataIn('min', 'Min', 'float', { default: numberValue('float', [0]), span: { min: -1000, max: 1000, step: 0.1 } }),
    dataIn('max', 'Max', 'float', { default: numberValue('float', [1]), span: { min: -1000, max: 1000, step: 0.1 } })
  ]
  readonly outputs = [dataOut('value', 'Value', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const lo = num(io.input('min'), 0)
    const hi = num(io.input('max'), 1)
    const a = Math.min(lo, hi)
    const b = Math.max(lo, hi)
    return { value: numberValue('float', [a + io.env.random() * (b - a)]) }
  }
}

class RandomIntNode extends LogicNodeDef {
  readonly id = 'logic_random_int'
  readonly label = 'Random Int'
  readonly group = 'Math & Random'
  readonly subgroup = 'Random & Dice'
  readonly icon = 'Dices'
  readonly tone = 'cyan' as const
  readonly description = 'Generate a random whole integer between Min and Max (inclusive).'
  readonly order = 221
  readonly inputs = [
    dataIn('min', 'Min', 'int', { default: numberValue('int', [1]), span: { min: -1000, max: 1000, step: 1 } }),
    dataIn('max', 'Max', 'int', { default: numberValue('int', [6]), span: { min: -1000, max: 1000, step: 1 } })
  ]
  readonly outputs = [dataOut('value', 'Value', 'int')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const lo = Math.round(num(io.input('min'), 1))
    const hi = Math.round(num(io.input('max'), 6))
    const a = Math.min(lo, hi)
    const b = Math.max(lo, hi)
    return { value: numberValue('int', [a + Math.floor(io.env.random() * (b - a + 1))]) }
  }
}

class DiceRollNode extends LogicNodeDef {
  readonly id = 'logic_dice_roll'
  readonly label = 'Dice Roll'
  readonly group = 'Math & Random'
  readonly subgroup = 'Random & Dice'
  readonly icon = 'Dices'
  readonly tone = 'cyan' as const
  readonly description = 'Roll a dice expression (e.g. 2d6+3) and output the integer total.'
  readonly order = 222
  readonly inputs = [
    dataIn('formula', 'Formula', 'string', { default: { kind: 'string', value: '2d6' }, hint: '2d6+3' })
  ]
  readonly outputs = [
    dataOut('total', 'Total', 'int'),
    dataOut('maxRoll', 'Is Max', 'bool')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const raw = str(io.input('formula'), '1d6').trim().toLowerCase()
    const m = /^(\d+)?d(\d+)([+-]\d+)?$/.exec(raw)
    if (!m) {
      const flat = Math.round(Number(raw) || 0)
      return { total: numberValue('int', [flat]), maxRoll: numberValue('bool', [0]) }
    }
    const count = Math.max(1, Math.min(50, Number(m[1] || 1)))
    const sides = Math.max(2, Math.min(1000, Number(m[2])))
    const mod = m[3] ? Number(m[3]) : 0
    let sum = 0
    for (let i = 0; i < count; i++) {
      sum += 1 + Math.floor(io.env.random() * sides)
    }
    return {
      total: numberValue('int', [sum + mod]),
      maxRoll: numberValue('bool', [sum === count * sides ? 1 : 0])
    }
  }
}

class ChanceNode extends LogicNodeDef {
  readonly id = 'logic_chance'
  readonly label = 'Chance %'
  readonly group = 'Math & Random'
  readonly subgroup = 'Random & Dice'
  readonly icon = 'Percent'
  readonly tone = 'cyan' as const
  readonly description = 'Returns true with the given percentage probability (0–100).'
  readonly order = 223
  readonly inputs = [
    dataIn('percent', 'Percent', 'float', { default: numberValue('float', [50]), span: { min: 0, max: 100, step: 1 } })
  ]
  readonly outputs = [dataOut('hit', 'Hit', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const pct = num(io.input('percent'), 50)
    return { hit: numberValue('bool', [io.env.random() * 100 < pct ? 1 : 0]) }
  }
}

class Noise2DNode extends LogicNodeDef {
  readonly id = 'logic_noise2d'
  readonly label = 'Noise 2D'
  readonly group = 'Math & Random'
  readonly subgroup = 'Random & Dice'
  readonly icon = 'Waves'
  readonly tone = 'cyan' as const
  readonly description = 'Deterministic 0..1 spatial noise sampled at a Vector2 position (great for organic variation).'
  readonly order = 224
  readonly inputs = [
    dataIn('pos', 'Position', 'vec2', { default: numberValue('vec2', [0, 0]) }),
    dataIn('scale', 'Scale', 'float', { default: numberValue('float', [0.1]), span: { min: 0.001, max: 10, step: 0.01 } }),
    dataIn('seed', 'Seed', 'int', { default: numberValue('int', [1337]), span: { min: 0, max: 99999, step: 1 } })
  ]
  readonly outputs = [dataOut('value', 'Value', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const pos = io.input('pos')
    const scale = num(io.input('scale'), 0.1)
    const seed = Math.round(num(io.input('seed'), 1337))
    const x = Math.floor(num(pos, 0, 0) * scale * 1000)
    const y = Math.floor(num(pos, 0, 1) * scale * 1000)
    let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    const norm = ((h ^ (h >>> 16)) >>> 0) / 4294967295
    return { value: numberValue('float', [norm]) }
  }
}

class MakeVec2Node extends LogicNodeDef {
  readonly id = 'logic_make_vec2'
  readonly label = 'Make Vector2'
  readonly group = 'Math & Random'
  readonly subgroup = 'Vectors'
  readonly icon = 'Move'
  readonly tone = 'cyan' as const
  readonly description = 'Compose X and Y floats into a Vector2.'
  readonly order = 230
  readonly inputs = [
    dataIn('x', 'X', 'float', { default: numberValue('float', [0]) }),
    dataIn('y', 'Y', 'float', { default: numberValue('float', [0]) })
  ]
  readonly outputs = [dataOut('vec', 'Vector2', 'vec2')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { vec: numberValue('vec2', [num(io.input('x'), 0), num(io.input('y'), 0)]) }
  }
}

class Vec2AddNode extends LogicNodeDef {
  readonly id = 'logic_vec2_add'
  readonly label = 'Add Vector2'
  readonly group = 'Math & Random'
  readonly subgroup = 'Vectors'
  readonly icon = 'Move'
  readonly tone = 'cyan' as const
  readonly description = 'Add an offset Vector2 to a base position.'
  readonly order = 231
  readonly inputs = [
    dataIn('a', 'A', 'vec2', { default: numberValue('vec2', [0, 0]) }),
    dataIn('b', 'Offset', 'vec2', { default: numberValue('vec2', [0, 0]) })
  ]
  readonly outputs = [dataOut('result', 'Result', 'vec2')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const a = io.input('a')
    const b = io.input('b')
    return { result: numberValue('vec2', [num(a, 0, 0) + num(b, 0, 0), num(a, 0, 1) + num(b, 0, 1)]) }
  }
}

class Distance2DNode extends LogicNodeDef {
  readonly id = 'logic_distance2d'
  readonly label = 'Distance 2D'
  readonly group = 'Math & Random'
  readonly subgroup = 'Vectors'
  readonly icon = 'Ruler'
  readonly tone = 'cyan' as const
  readonly description = 'Euclidean distance between two Vector2 positions.'
  readonly order = 232
  readonly inputs = [
    dataIn('a', 'A', 'vec2', { default: numberValue('vec2', [0, 0]) }),
    dataIn('b', 'B', 'vec2', { default: numberValue('vec2', [0, 0]) })
  ]
  readonly outputs = [dataOut('distance', 'Distance', 'float')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const a = io.input('a')
    const b = io.input('b')
    return { distance: numberValue('float', [Math.hypot(num(a, 0, 0) - num(b, 0, 0), num(a, 0, 1) - num(b, 0, 1))]) }
  }
}

class CompareNode extends LogicNodeDef {
  readonly id = 'logic_compare'
  readonly label = 'Compare'
  readonly group = 'Math & Random'
  readonly subgroup = 'Logic & Compare'
  readonly icon = 'Scale'
  readonly tone = 'cyan' as const
  readonly description = 'Compare two numbers (==, !=, >, >=, <, <=) and output a Bool.'
  readonly order = 240
  readonly inputs = [
    dataIn('a', 'A', 'float', { default: numberValue('float', [0]) }),
    dataIn('b', 'B', 'float', { default: numberValue('float', [0]) }),
    dataIn('op', 'Operator', 'string', { default: { kind: 'string', value: '>=' }, hint: '== != > >= < <=' })
  ]
  readonly outputs = [dataOut('result', 'Result', 'bool')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const a = num(io.input('a'), 0)
    const b = num(io.input('b'), 0)
    const op = str(io.input('op'), '>=').trim()
    const ok =
      op === '==' || op === 'eq' ? a === b
        : op === '!=' || op === 'neq' ? a !== b
        : op === '>' || op === 'gt' ? a > b
        : op === '<' || op === 'lt' ? a < b
        : op === '<=' || op === 'lte' ? a <= b
        : a >= b
    return { result: numberValue('bool', [ok ? 1 : 0]) }
  }
}

class BoolLogicNode extends LogicNodeDef {
  readonly id: string
  readonly label: string
  readonly group = 'Math & Random'
  readonly subgroup = 'Logic & Compare'
  readonly icon = 'GitMerge'
  readonly tone = 'cyan' as const
  readonly description: string
  readonly order: number
  readonly inputs
  readonly outputs = [dataOut('result', 'Result', 'bool')]
  private readonly fn: (a: boolean, b: boolean) => boolean

  constructor(id: string, label: string, description: string, order: number, unary: boolean, fn: (a: boolean, b: boolean) => boolean) {
    super()
    this.id = id
    this.label = label
    this.description = description
    this.order = order
    this.fn = fn
    this.inputs = unary
      ? [dataIn('a', 'In', 'bool', { default: numberValue('bool', [0]) })]
      : [
          dataIn('a', 'A', 'bool', { default: numberValue('bool', [0]) }),
          dataIn('b', 'B', 'bool', { default: numberValue('bool', [0]) })
        ]
  }

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { result: numberValue('bool', [this.fn(bool(io.input('a')), bool(io.input('b'))) ? 1 : 0]) }
  }
}

registerLogicNode(new BinaryMathNode('logic_add', 'Add', 'A + B', 201, 1, (a, b) => a + b), 'builtin')
registerLogicNode(new BinaryMathNode('logic_sub', 'Subtract', 'A - B', 202, 1, (a, b) => a - b), 'builtin')
registerLogicNode(new BinaryMathNode('logic_mul', 'Multiply', 'A * B', 203, 2, (a, b) => a * b), 'builtin')
registerLogicNode(new BinaryMathNode('logic_div', 'Divide', 'A / B (safe 0 on divide-by-zero)', 204, 2, (a, b) => (b === 0 ? 0 : a / b)), 'builtin')
registerLogicNode(new BinaryMathNode('logic_mod', 'Modulo', 'Remainder of A % B (safe 0 on divide-by-zero)', 204.5, 5, (a, b) => (b === 0 ? 0 : a % b)), 'builtin')
registerLogicNode(new BinaryMathNode('logic_min', 'Min', 'Smaller of A and B', 205, 0, Math.min), 'builtin')
registerLogicNode(new BinaryMathNode('logic_max', 'Max', 'Larger of A and B', 206, 0, Math.max), 'builtin')
registerLogicNode(new ClampNode(), 'builtin')
registerLogicNode(new LerpNode(), 'builtin')
registerLogicNode(new RandomFloatNode(), 'builtin')
registerLogicNode(new RandomIntNode(), 'builtin')
registerLogicNode(new DiceRollNode(), 'builtin')
registerLogicNode(new ChanceNode(), 'builtin')
registerLogicNode(new Noise2DNode(), 'builtin')
registerLogicNode(new MakeVec2Node(), 'builtin')
registerLogicNode(new Vec2AddNode(), 'builtin')
registerLogicNode(new Distance2DNode(), 'builtin')
registerLogicNode(new CompareNode(), 'builtin')
registerLogicNode(new BoolLogicNode('logic_and', 'And', 'True when both A and B are true.', 241, false, (a, b) => a && b), 'builtin')
registerLogicNode(new BoolLogicNode('logic_or', 'Or', 'True when either A or B is true.', 242, false, (a, b) => a || b), 'builtin')
registerLogicNode(new BoolLogicNode('logic_not', 'Not', 'Inverts a Bool.', 243, true, (a) => !a), 'builtin')

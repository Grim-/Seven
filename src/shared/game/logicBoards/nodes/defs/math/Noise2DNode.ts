import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { numOf } from '../../read'

class Noise2DNode extends LogicNodeDef {
  readonly id = 'logic_noise2d'
  readonly label = 'Noise 2D'
  readonly groupId = 'math'
  readonly subgroupId = 'random'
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
    const scale = numOf(io.input('scale'), 0.1)
    const seed = Math.round(numOf(io.input('seed'), 1337))
    const x = Math.floor(numOf(pos, 0, 0) * scale * 1000)
    const y = Math.floor(numOf(pos, 0, 1) * scale * 1000)
    let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0
    h = Math.imul(h ^ (h >>> 13), 1274126177)
    const norm = ((h ^ (h >>> 16)) >>> 0) / 4294967295
    return { value: numberValue('float', [norm]) }
  }
}

registerLogicNode(new Noise2DNode(), 'builtin')

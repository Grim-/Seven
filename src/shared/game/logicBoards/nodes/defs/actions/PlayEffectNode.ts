import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { numOf, strOf } from '../../read'

class PlayEffectNode extends LogicNodeDef {
  readonly id = 'logic_play_vfx'
  readonly label = 'Play Effect'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'Sparkles'
  readonly tone = 'ok' as const
  readonly description = 'Spawn a VFX Studio prefab at Position on Target Map.'
  readonly order = 612
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef'),
    dataIn('position', 'Position', 'vec2', { default: numberValue('vec2', [0, 0]) }),
    dataIn('prefab', 'VFX Prefab', 'vfxPrefab'),
    dataIn('intensity', 'Intensity', 'float', { default: numberValue('float', [1]), span: { min: 0.1, max: 3, step: 0.1 } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const pos = io.input('position')
    const pt: [number, number] = [numOf(pos, io.env.position[0], 0), numOf(pos, io.env.position[1], 1)]
    io.note(io.env.services.playVfx(targetMap, pt, strOf(io.input('prefab')), numOf(io.input('intensity'), 1)), 'pass')
    io.fire('next')
  }
}

registerLogicNode(new PlayEffectNode(), 'builtin')

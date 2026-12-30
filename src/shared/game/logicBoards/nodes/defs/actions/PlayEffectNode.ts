import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { tell } from '../../parts'
import { numOf, strOf } from '../../read'

class PlayEffectNode extends LogicNodeDef {
  readonly id = 'logic_play_vfx'
  readonly label = 'Play Effect'
  readonly groupId = 'actions'
  readonly subgroupId = 'maps'
  readonly icon = 'Sparkles'
  readonly tone = 'ok' as const
  readonly description = 'Play a visual effect at Position on Target Map.'
  readonly order = 612
  readonly inputs = [
    execIn(),
    dataIn('targetMap', 'Target Map', 'mapRef', { hint: 'Defaults to the current map when unwired' }),
    dataIn('position', 'Position', 'vec2', { optional: true, hint: 'The tile the effect plays on; left out, where this happened' }),
    dataIn('prefab', 'Visual Effect', 'vfxPrefab', { hint: 'Which VFX Studio effect to play' }),
    dataIn('intensity', 'Intensity', 'float', { section: 'Tuning', default: numberValue('float', [1]), span: { min: 0.1, max: 3, step: 0.1 }, hint: 'Scale / strength multiplier for the effect' })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetMap = strOf(io.input('targetMap'), io.env.activeMapRef)
    const pos = io.input('position')
    const pt: [number, number] = [numOf(pos, io.env.position[0], 0), numOf(pos, io.env.position[1], 1)]
    tell(io, io.env.services.playVfx(targetMap, pt, strOf(io.input('prefab')).trim(), numOf(io.input('intensity'), 1)))
    io.fire('next')
  }
}

registerLogicNode(new PlayEffectNode(), 'builtin')

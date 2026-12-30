import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { tell } from '../../parts'
import { boolOf, strOf } from '../../read'

class RestNode extends LogicNodeDef {
  readonly id = 'logic_rest'
  readonly label = 'Rest'
  readonly groupId = 'actions'
  readonly subgroupId = 'encounters'
  readonly icon = 'Flame'
  readonly tone = 'ok' as const
  readonly description = 'Opens a Rest & Recovery prompt in Play View (or restores party vitals directly).'
  readonly order = 631
  readonly pieces = ['world.restPoint']
  readonly inputs = [
    execIn(),
    dataIn('title', 'Rest Title', 'string', { default: { kind: 'string', value: 'Sanctuary Hearthfire' } }),
    dataIn('mode', 'Rest Type', 'string', {
      default: { kind: 'string', value: 'long' },
      choices: [
        { value: 'short', label: 'Short Rest' },
        { value: 'long', label: 'Long Rest (Full Restore)' }
      ]
    }),
    dataIn('fullRestore', 'Instant Heal Party', 'bool', { optional: true, default: numberValue('bool', [1]) })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const title = strOf(io.input('title'), 'Sanctuary Hearthfire')
    const mode = strOf(io.input('mode'), 'long') === 'short' ? 'short' : 'long'
    const fullRestore = boolOf(io.input('fullRestore'), true)
    tell(io, io.env.services.openRest({ title, mode, fullRestore }))
    io.fire('next')
  }
}

registerLogicNode(new RestNode(), 'builtin')

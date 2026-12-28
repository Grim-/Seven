import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { entityIdOf, numOf, strOf } from '../../read'

class ModifyBuffNode extends LogicNodeDef {
  readonly id = 'logic_modify_buff'
  readonly label = 'Modify Buff'
  readonly groupId = 'actions'
  readonly subgroupId = 'characters'
  readonly icon = 'Shield'
  readonly tone = 'accent' as const
  readonly description = 'Apply or remove a catalog Buff on the wired Target entity.'
  readonly order = 503
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('buff', 'Buff', 'buff', { common: true, section: 'Common' }),
    dataIn('action', 'Action', 'string', {
      common: true,
      section: 'Common',
      default: { kind: 'string', value: 'apply' },
      choices: [
        { value: 'apply', label: 'Apply' },
        { value: 'remove', label: 'Remove' }
      ]
    }),
    dataIn('stacks', 'Stacks', 'int', { section: 'Duration', default: numberValue('int', [1]), span: { min: 1, max: 99, step: 1 } }),
    dataIn('rounds', 'Rounds', 'int', { section: 'Duration', default: numberValue('int', [3]), span: { min: 0, max: 99, step: 1 } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Modify Buff requires a wired Target entity')
      io.note('Skipped Modify Buff: Target is unwired', 'fail')
      io.fire('next')
      return
    }
    const buffId = strOf(io.input('buff'))
    const action = strOf(io.input('action'), 'apply')
    const stacks = Math.round(numOf(io.input('stacks'), 1))
    const rounds = Math.round(numOf(io.input('rounds'), 3))
    io.note(io.env.services.modifyBuff(targetId, buffId, action, stacks, rounds), 'pass')
    io.fire('next')
  }
}

registerLogicNode(new ModifyBuffNode(), 'builtin')

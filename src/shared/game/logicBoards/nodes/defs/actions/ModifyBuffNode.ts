import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { ROLLS_IN, runPiecesOn, targetsIn, targetsOf } from '../../parts'
import { numOf, strOf } from '../../read'

class ModifyBuffNode extends LogicNodeDef {
  readonly id = 'logic_modify_buff'
  readonly label = 'Modify Buff'
  readonly groupId = 'actions'
  readonly subgroupId = 'characters'
  readonly icon = 'Shield'
  readonly tone = 'accent' as const
  readonly description = 'Puts a Buff on Target, or on everyone in a Group, or takes it off. Taking it off takes all of it; Remove Stacks takes only some.'
  readonly order = 503
  readonly pieces = ['action.applyBuff', 'action.removeBuff']
  readonly inputs = [
    execIn(),
    targetsIn(),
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
    dataIn('stacks', 'Stacks', 'int', { section: 'Duration', default: numberValue('int', [1]), span: { min: 1, max: 99, step: 1 }, hint: 'When applying: how many to put on' }),
    dataIn('rounds', 'Rounds', 'int', { section: 'Duration', default: numberValue('int', [3]), span: { min: 0, max: 99, step: 1 }, hint: 'When applying: how long it lasts. 0: as long as the buff itself says' }),
    { ...ROLLS_IN, section: 'Duration' }
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    runPiecesOn(io, targetsOf(io, this.label), () => {
      const buff = strOf(io.input('buff'))
      if (!buff) {
        io.issue(`${this.label} has no Buff picked`)
        return null
      }
      if (strOf(io.input('action'), 'apply') === 'remove') return { defs: [{ type: 'action.removeBuff', buff }] }
      const stacks = Math.max(1, Math.round(numOf(io.input('stacks'), 1)))
      const seconds = Math.max(0, Math.round(numOf(io.input('rounds'), 3))) * io.env.services.roundSeconds()
      return { defs: [{ type: 'action.applyBuff', buff, stacks, seconds }] }
    })
    io.fire('next')
  }
}

registerLogicNode(new ModifyBuffNode(), 'builtin')

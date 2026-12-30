import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { entityIdOf, numOf, strOf } from '../../read'

class SkillCheckNode extends LogicNodeDef {
  readonly id = 'logic_skill_check'
  readonly label = 'Skill Check'
  readonly groupId = 'info'
  readonly subgroupId = 'characters'
  readonly icon = 'Dices'
  readonly tone = 'alert' as const
  readonly description = 'Roll a skill/ability check for the wired Target entity against DC and branch Pass / Fail.'
  readonly order = 410
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('checkId', 'Check', 'check', { default: { kind: 'ref', refType: 'check', id: 'perception' } }),
    dataIn('dc', 'DC', 'int', { default: numberValue('int', [12]), span: { min: 1, max: 40, step: 1 } })
  ]
  readonly outputs = [
    execOut('pass', 'Pass'),
    execOut('fail', 'Fail'),
    dataOut('total', 'Roll Total', 'int')
  ]

  execute(io: LogicNodeIO): void {
    const targetId = entityIdOf(io.input('target'))
    if (!targetId) {
      io.issue('Skill Check has no Target entity wired')
      io.note('Skipped Skill Check: no Target entity wired', 'fail')
      io.fire('fail', { total: numberValue('int', [0]) })
      return
    }
    const checkId = strOf(io.input('checkId'), 'perception') || 'perception'
    const dc = Math.round(numOf(io.input('dc'), 12))
    const res = io.env.services.skillCheck(targetId, checkId, dc)
    if (res.problem) io.issue(res.problem)
    io.note(res.summary, res.passed ? 'pass' : 'fail')
    io.fire(res.passed ? 'pass' : 'fail', { total: numberValue('int', [res.total]) })
  }
}

registerLogicNode(new SkillCheckNode(), 'builtin')

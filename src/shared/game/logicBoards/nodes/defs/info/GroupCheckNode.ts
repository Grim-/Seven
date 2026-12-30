import { LogicNodeDef, dataIn, dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue } from '../../../../../graphTypes'
import { Choices, type Choice } from '../../parts'
import { groupOf, numOf, strOf } from '../../read'

interface Needed extends Choice {
  enough(passed: number, all: number): boolean
}

const NEEDED = new Choices<Needed>('needed', 'Passes When', [
  { value: 'half', label: 'at least half pass', enough: (passed, all) => passed * 2 >= all },
  { value: 'anyone', label: 'anyone passes', enough: (passed) => passed > 0 },
  { value: 'everyone', label: 'everyone passes', enough: (passed, all) => passed === all }
])

class GroupCheckNode extends LogicNodeDef {
  readonly id = 'logic_group_check'
  readonly label = 'Group Check'
  readonly groupId = 'info'
  readonly subgroupId = 'groups'
  readonly icon = 'UsersRound'
  readonly tone = 'alert' as const
  readonly description = 'Everyone in a Group rolls the same check, each with their own skills. Runs Pass or Fail for the Group together, and gives those who passed and those who failed as Groups of their own.'
  readonly order = 309
  readonly inputs = [
    execIn(),
    dataIn('group', 'Group', 'entityList', { wireOnly: true }),
    dataIn('checkId', 'Check', 'check', { default: { kind: 'ref', refType: 'check', id: 'stealth' } }),
    dataIn('dc', 'DC', 'int', { default: numberValue('int', [12]), span: { min: 1, max: 40, step: 1 } }),
    NEEDED.input
  ]
  readonly outputs = [
    execOut('pass', 'Pass'),
    execOut('fail', 'Fail'),
    dataOut('passed', 'Who Passed', 'entityList'),
    dataOut('failed', 'Who Failed', 'entityList')
  ]

  execute(io: LogicNodeIO): void {
    const ids = groupOf(io.input('group'))
    const checkId = strOf(io.input('checkId'), 'stealth') || 'stealth'
    const dc = Math.round(numOf(io.input('dc'), 12))
    const rolled = ids.map((id) => ({ id, ...io.env.services.skillCheck(id, checkId, dc) }))
    for (const { problem, summary, passed } of rolled) {
      if (problem) io.issue(problem)
      io.note(summary, passed ? 'pass' : 'fail')
    }
    const who = (did: boolean) => ({ kind: 'entityList' as const, ids: rolled.filter((r) => r.passed === did).map((r) => r.id) })
    const passed = who(true)
    const held = ids.length > 0 && Boolean(NEEDED.picked(io)?.enough(passed.ids.length, ids.length))
    io.note(ids.length ? `${passed.ids.length} of ${ids.length} passed` : 'Nobody is in the Group', held ? 'pass' : 'fail')
    io.fire(held ? 'pass' : 'fail', { passed, failed: who(false) })
  }
}

registerLogicNode(new GroupCheckNode(), 'builtin')

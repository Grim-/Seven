import {
  LogicNodeDef,
  dataIn,
  dataOut,
  execIn,
  execOut,
  registerLogicNode,
  type LogicNodeIO
} from '../../../../extensions/logicBoards/nodes'
import { compAt, numberValue, type GraphValue } from '../../../../graphTypes'

const boolOf = (v: GraphValue | null, fallback = false): boolean =>
  v?.kind === 'number' && v.lanes[0] !== undefined ? compAt(v.lanes[0], 0, 1) > 0 : fallback
const numOf = (v: GraphValue | null, fallback = 0): number =>
  v?.kind === 'number' && v.lanes[0] !== undefined ? compAt(v.lanes[0], 0, 1) : fallback
const strOf = (v: GraphValue | null, fallback = ''): string =>
  v?.kind === 'string' ? v.value : v?.kind === 'ref' ? v.id : fallback
const entityIdOf = (v: GraphValue | null): string => (v?.kind === 'entity' ? v.id : '')

class BranchNode extends LogicNodeDef {
  readonly id = 'logic_branch'
  readonly label = 'Branch (If)'
  readonly group = 'Flow & Guards'
  readonly subgroup = 'Branching'
  readonly icon = 'GitBranch'
  readonly tone = 'alert' as const
  readonly description = 'Routes execution to True or False based on a Bool condition.'
  readonly order = 401
  readonly inputs = [
    execIn(),
    dataIn('condition', 'Condition', 'bool', { default: numberValue('bool', [1]) })
  ]
  readonly outputs = [
    execOut('true', 'True'),
    execOut('false', 'False')
  ]

  execute(io: LogicNodeIO): void {
    const cond = boolOf(io.input('condition'), false)
    io.note(`Branch → ${cond ? 'True' : 'False'}`, cond ? 'pass' : 'fail')
    io.fire(cond ? 'true' : 'false')
  }
}

class SequenceNode extends LogicNodeDef {
  readonly id = 'logic_sequence'
  readonly label = 'Sequence'
  readonly group = 'Flow & Guards'
  readonly subgroup = 'Branching'
  readonly icon = 'ListOrdered'
  readonly tone = 'alert' as const
  readonly description = 'Fires Then 1, Then 2, and Then 3 in order.'
  readonly order = 402
  readonly inputs = [execIn()]
  readonly outputs = [
    execOut('then1', 'Then 1'),
    execOut('then2', 'Then 2'),
    execOut('then3', 'Then 3')
  ]

  execute(io: LogicNodeIO): void {
    io.note('Sequence (1 → 2 → 3)', 'info')
    io.fire('then1')
    io.fire('then2')
    io.fire('then3')
  }
}

class ForEachEntityNode extends LogicNodeDef {
  readonly id = 'logic_for_each_entity'
  readonly label = 'For Each Entity'
  readonly group = 'Flow & Guards'
  readonly subgroup = 'Loops'
  readonly icon = 'Repeat'
  readonly tone = 'alert' as const
  readonly description = 'Runs Loop Body once for every Entity in an Entity List, then fires Done.'
  readonly order = 403
  readonly inputs = [
    execIn(),
    dataIn('list', 'Entities', 'entityList', { wireOnly: true })
  ]
  readonly outputs = [
    execOut('loop', 'Loop Body'),
    dataOut('item', 'Entity', 'entity'),
    dataOut('index', 'Index', 'int'),
    execOut('done', 'Done')
  ]

  execute(io: LogicNodeIO): void {
    const listVal = io.input('list')
    const ids = listVal?.kind === 'entityList' ? listVal.ids : []
    io.note(`For Each Entity (${ids.length} item${ids.length === 1 ? '' : 's'})`, 'info')
    for (let i = 0; i < ids.length; i++) {
      const info = io.env.services.getEntityInfo(ids[i])
      io.fire('loop', {
        item: { kind: 'entity', id: ids[i], position: info.position, hp: info.hp, maxHp: info.maxHp, name: info.name },
        index: numberValue('int', [i])
      })
    }
    io.fire('done')
  }
}

class RepeatNode extends LogicNodeDef {
  readonly id = 'logic_repeat'
  readonly label = 'Repeat N Times'
  readonly group = 'Flow & Guards'
  readonly subgroup = 'Loops'
  readonly icon = 'Repeat'
  readonly tone = 'alert' as const
  readonly description = 'Runs Loop Body Count times (capped at 64), outputting Index each iteration, then fires Done.'
  readonly order = 404
  readonly inputs = [
    execIn(),
    dataIn('count', 'Count', 'int', { default: numberValue('int', [3]), span: { min: 0, max: 64, step: 1 } })
  ]
  readonly outputs = [
    execOut('loop', 'Loop Body'),
    dataOut('index', 'Index', 'int'),
    execOut('done', 'Done')
  ]

  execute(io: LogicNodeIO): void {
    const count = Math.max(0, Math.min(64, Math.round(numOf(io.input('count'), 0))))
    io.note(`Repeat ${count}×`, 'info')
    for (let i = 0; i < count; i++) {
      io.fire('loop', { index: numberValue('int', [i]) })
    }
    io.fire('done')
  }
}

class OnceNode extends LogicNodeDef {
  readonly id = 'logic_once'
  readonly label = 'Once (One-Shot)'
  readonly group = 'Flow & Guards'
  readonly subgroup = 'Guards'
  readonly icon = 'Sparkles'
  readonly tone = 'alert' as const
  readonly description = 'Fires First Time only once for Key; subsequent visits fire Already Ran.'
  readonly order = 405
  readonly inputs = [
    execIn(),
    dataIn('key', 'Once Key', 'string', { default: { kind: 'string', value: 'once_key' } })
  ]
  readonly outputs = [
    execOut('first', 'First Time'),
    execOut('already', 'Already Ran')
  ]

  execute(io: LogicNodeIO): void {
    const key = strOf(io.input('key')).trim() || `once:${io.nodeId}`
    const already = Boolean(io.env.services.getFlag(key))
    if (!already) io.env.services.setFlag(key, true)
    io.note(already ? `Once "${key}" → Already Ran` : `Once "${key}" → First Time`, already ? 'info' : 'pass')
    io.fire(already ? 'already' : 'first')
  }
}

class CooldownNode extends LogicNodeDef {
  readonly id = 'logic_cooldown'
  readonly label = 'Cooldown'
  readonly group = 'Flow & Guards'
  readonly subgroup = 'Guards'
  readonly icon = 'Clock'
  readonly tone = 'alert' as const
  readonly description = 'Prevents re-running until Minutes have elapsed on the World Clock.'
  readonly order = 406
  readonly inputs = [
    execIn(),
    dataIn('key', 'Cooldown Key', 'string', { default: { kind: 'string', value: 'cooldown_key' } }),
    dataIn('minutes', 'Minutes', 'int', { default: numberValue('int', [60]), span: { min: 1, max: 10080, step: 5 } })
  ]
  readonly outputs = [
    execOut('ready', 'Ready'),
    execOut('cooling', 'On Cooldown')
  ]

  execute(io: LogicNodeIO): void {
    const key = strOf(io.input('key')).trim() || `cd:${io.nodeId}`
    const cooling = Boolean(io.env.services.getFlag(key))
    io.note(cooling ? `Cooldown "${key}" → On Cooldown` : `Cooldown "${key}" → Ready`, cooling ? 'fail' : 'pass')
    io.fire(cooling ? 'cooling' : 'ready')
  }
}

class SkillCheckNode extends LogicNodeDef {
  readonly id = 'logic_skill_check'
  readonly label = 'Skill Check'
  readonly group = 'Flow & Guards'
  readonly subgroup = 'Checks'
  readonly icon = 'Dices'
  readonly tone = 'alert' as const
  readonly description = 'Roll a skill/ability check for the wired Target entity against DC and branch Pass / Fail.'
  readonly order = 410
  readonly inputs = [
    execIn(),
    dataIn('target', 'Target', 'entity', { wireOnly: true }),
    dataIn('checkId', 'Skill / Check', 'string', { default: { kind: 'string', value: 'perception' } }),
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
    io.note(res.summary, res.passed ? 'pass' : 'fail')
    io.fire(res.passed ? 'pass' : 'fail', { total: numberValue('int', [res.total]) })
  }
}

class EmitSignalNode extends LogicNodeDef {
  readonly id = 'logic_emit_signal'
  readonly label = 'Emit Signal'
  readonly group = 'Flow & Guards'
  readonly subgroup = 'Signals & Boards'
  readonly icon = 'Radio'
  readonly tone = 'alert' as const
  readonly description = 'Broadcast a named World Signal so any listening Logic Boards react immediately.'
  readonly order = 420
  readonly inputs = [
    execIn(),
    dataIn('signal', 'Signal', 'signal', { default: { kind: 'ref', refType: 'signal', id: '' }, hint: 'lever_pulled' }),
    dataIn('payload', 'Payload', 'string', { optional: true, default: { kind: 'string', value: '' } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const sig = strOf(io.input('signal')).trim()
    const payload = strOf(io.input('payload'))
    if (!sig) {
      io.issue('Emit Signal has no signal name')
      io.note('Skipped Emit Signal: empty signal name', 'fail')
    } else {
      io.note(io.env.services.emitSignal(sig, payload), 'pass')
    }
    io.fire('next')
  }
}

class InvokeStoryboardNode extends LogicNodeDef {
  readonly id = 'logic_invoke_storyboard'
  readonly label = 'Invoke Storyboard'
  readonly group = 'Flow & Guards'
  readonly subgroup = 'Signals & Boards'
  readonly icon = 'Film'
  readonly tone = 'ok' as const
  readonly description = 'Launch a narrative Storyboard from this Logic Board cleanly without coupling.'
  readonly order = 421
  readonly inputs = [
    execIn(),
    dataIn('storyboard', 'Storyboard', 'storyboardRef')
  ]
  readonly outputs = [execOut('done', 'Done')]

  execute(io: LogicNodeIO): void {
    const id = strOf(io.input('storyboard')).trim()
    if (!id) {
      io.issue('Invoke Storyboard has no Storyboard selected')
      io.note('Skipped Invoke Storyboard: no board selected', 'fail')
    } else {
      io.note(io.env.services.invokeStoryboard(id), 'pass')
    }
    io.fire('done')
  }
}

class CallLogicBoardNode extends LogicNodeDef {
  readonly id = 'logic_call_board'
  readonly label = 'Call Logic Board'
  readonly group = 'Flow & Guards'
  readonly subgroup = 'Signals & Boards'
  readonly icon = 'Workflow'
  readonly tone = 'cyan' as const
  readonly description = 'Run another Logic Board (or re-enter this board for a next-floor loop).'
  readonly order = 422
  readonly inputs = [
    execIn(),
    dataIn('board', 'Logic Board', 'board')
  ]
  readonly outputs = [execOut('done', 'Done')]

  execute(io: LogicNodeIO): void {
    const id = strOf(io.input('board')).trim()
    if (!id) {
      io.issue('Call Logic Board has no board selected')
      io.note('Skipped Call Logic Board: no board selected', 'fail')
    } else {
      io.note(io.env.services.callLogicBoard(id, {}), 'pass')
    }
    io.fire('done')
  }
}

registerLogicNode(new BranchNode(), 'builtin')
registerLogicNode(new SequenceNode(), 'builtin')
registerLogicNode(new ForEachEntityNode(), 'builtin')
registerLogicNode(new RepeatNode(), 'builtin')
registerLogicNode(new OnceNode(), 'builtin')
registerLogicNode(new CooldownNode(), 'builtin')
registerLogicNode(new SkillCheckNode(), 'builtin')
registerLogicNode(new EmitSignalNode(), 'builtin')
registerLogicNode(new InvokeStoryboardNode(), 'builtin')
registerLogicNode(new CallLogicBoardNode(), 'builtin')

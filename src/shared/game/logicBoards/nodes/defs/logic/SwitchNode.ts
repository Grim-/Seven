import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import type { MapOutputSpec } from '../../../../../graphTypes'
import { InputRows } from '../../parts'
import { strOf } from '../../read'

const CASES = new InputRows('Case', { type: { type: 'string' }, default: { kind: 'string', value: '' }, hint: 'night' })

class SwitchNode extends LogicNodeDef {
  readonly id = 'logic_switch'
  readonly label = 'Switch'
  readonly groupId = 'logic'
  readonly subgroupId = 'branching'
  readonly icon = 'GitFork'
  readonly tone = 'alert' as const
  readonly description =
    'Runs the path of the first case that Value is, such as a Day Phase, a Stance or a flag’s Text; Otherwise when it is none of them. Capitals make no difference.'
  readonly order = 401.2
  readonly inputs = [execIn(), dataIn('value', 'Value', 'string', { default: { kind: 'string', value: '' } }), ...CASES.inputs]
  readonly variadic = CASES.variadic

  outputsFor(params: Record<string, unknown>): readonly MapOutputSpec[] {
    return [...CASES.paths(params), execOut('other', 'Otherwise', 'Runs when Value is none of the cases')]
  }

  execute(io: LogicNodeIO): void {
    const text = (port: string) => strOf(io.input(port)).trim()
    const value = text('value')
    // A case left empty is one nobody filled in, not a match for an empty value.
    const hit = CASES.idsOf(io).find((id) => text(id) !== '' && text(id).toLowerCase() === value.toLowerCase())
    io.note(`Switch "${value}" → ${hit ? text(hit) : 'Otherwise'}`, 'pass')
    io.fire(hit ? CASES.pathOf(hit) : 'other')
  }
}

registerLogicNode(new SwitchNode(), 'builtin')

import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { compAt } from '../../../../../graphTypes'
import { strOf } from '../../read'

class SetFlagNode extends LogicNodeDef {
  readonly id = 'logic_set_flag'
  readonly label = 'Set Flag'
  readonly groupId = 'actions'
  readonly subgroupId = 'world'
  readonly icon = 'Flag'
  readonly tone = 'ok' as const
  readonly description = 'Persist a flag or variable on the active World Save.'
  readonly order = 620
  readonly inputs = [
    execIn(),
    dataIn('key', 'Key', 'string', { default: { kind: 'string', value: '' } }),
    dataIn('value', 'Value', 'string', { default: { kind: 'string', value: 'true' } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const key = strOf(io.input('key')).trim()
    const rawVal = io.input('value')
    const rawParam = io.param('inline:value') ?? io.param('value')
    let parsed: string | number | boolean = true
    if (rawVal?.kind === 'number') {
      parsed = rawVal.type === 'bool' ? compAt(rawVal.lanes[0], 0, 1) > 0 : compAt(rawVal.lanes[0], 0, 1)
    } else if (typeof rawParam === 'number' || typeof rawParam === 'boolean') {
      parsed = rawParam
    } else if (rawVal?.kind === 'string') {
      const val = rawVal.value
      if (val === 'true') parsed = true
      else if (val === 'false') parsed = false
      else if (val !== '' && !Number.isNaN(Number(val))) parsed = Number(val)
      else parsed = val
    } else if (typeof rawParam === 'string' && rawParam !== '') {
      if (rawParam === 'true') parsed = true
      else if (rawParam === 'false') parsed = false
      else if (!Number.isNaN(Number(rawParam))) parsed = Number(rawParam)
      else parsed = rawParam
    }
    if (key) {
      io.env.services.setFlag(key, parsed)
      io.note(`Set "${key}" = ${String(parsed)}`, 'pass')
    } else {
      io.issue('Set Flag has an empty Key')
      io.note('Skipped Set Flag: empty key', 'fail')
    }
    io.fire('next')
  }
}

registerLogicNode(new SetFlagNode(), 'builtin')

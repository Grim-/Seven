import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { strOf } from '../../read'

class GetFlagNode extends LogicNodeDef {
  readonly id = 'logic_get_flag'
  readonly label = 'Get Flag'
  readonly groupId = 'info'
  readonly subgroupId = 'world'
  readonly icon = 'Flag'
  readonly tone = 'ok' as const
  readonly description = 'Read a saved world flag or variable as text, number, and isSet bool.'
  readonly order = 321
  readonly inputs = [dataIn('key', 'Key', 'string', { default: { kind: 'string', value: '' }, hint: 'flag_name' })]
  readonly outputs = [
    dataOut('isSet', 'Is Set', 'bool'),
    dataOut('text', 'Text', 'string'),
    dataOut('number', 'Number', 'float')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const key = strOf(io.input('key')).trim()
    const raw = key ? io.env.services.getFlag(key) : undefined
    const isSet = Boolean(raw)
    const num = typeof raw === 'number' ? raw : Number(raw) || 0
    return {
      isSet: numberValue('bool', [isSet ? 1 : 0]),
      text: { kind: 'string', value: raw === undefined ? '' : String(raw) },
      number: numberValue('float', [num])
    }
  }
}

registerLogicNode(new GetFlagNode(), 'builtin')

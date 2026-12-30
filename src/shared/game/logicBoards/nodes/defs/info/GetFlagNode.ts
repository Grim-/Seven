import { dataOut, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult } from '../../../../../graphTypes'
import { CheckNodeDef } from '../../kinds/CheckNodeDef'
import { FLAG_OF, flagKeyIn } from '../../parts'
import { entityIdOf, strOf } from '../../read'

class GetFlagNode extends CheckNodeDef {
  protected readonly answer = 'isSet'
  protected readonly paths = ['on', 'off'] as const
  readonly id = 'logic_get_flag'
  readonly label = 'Get Flag'
  readonly groupId = 'info'
  readonly subgroupId = 'world'
  readonly icon = 'Flag'
  readonly tone = 'ok' as const
  readonly description =
    'Reads a flag kept on the World Save, and runs On or Off by it. A flag holding false, 0 or nothing is Off; Has Value says whether anything was ever saved under Key.'
  readonly order = 321
  readonly conditions = ['storyFlag']
  readonly inputs = [execIn(), flagKeyIn('flag_name'), FLAG_OF]
  readonly outputs = [
    execOut('on', 'On'),
    execOut('off', 'Off'),
    dataOut('isSet', 'Is On', 'bool', 'False for a flag holding false, 0 or nothing'),
    dataOut('exists', 'Has Value', 'bool', 'True once anything is saved under Key, even false or 0'),
    dataOut('text', 'Text', 'string'),
    dataOut('number', 'Number', 'float')
  ]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const key = strOf(io.input('key')).trim()
    const raw = key ? io.env.services.getFlag(key, entityIdOf(io.input(FLAG_OF.id))) : undefined
    return {
      isSet: numberValue('bool', [raw ? 1 : 0]),
      exists: numberValue('bool', [raw === undefined ? 0 : 1]),
      text: { kind: 'string', value: raw === undefined ? '' : String(raw) },
      number: numberValue('float', [Number(raw) || 0])
    }
  }
}

registerLogicNode(new GetFlagNode(), 'builtin')

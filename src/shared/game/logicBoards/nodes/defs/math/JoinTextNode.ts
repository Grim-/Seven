import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import type { GraphNodeResult } from '../../../../../graphTypes'
import { InputRows } from '../../parts'
import { strOf } from '../../read'

const TEXTS = new InputRows('Text', { type: { type: 'string' }, default: { kind: 'string', value: '' } })

class JoinTextNode extends LogicNodeDef {
  readonly id = 'logic_join_text'
  readonly label = 'Join Text'
  readonly groupId = 'math'
  readonly subgroupId = 'text'
  readonly icon = 'Type'
  readonly tone = 'cyan' as const
  readonly description = 'Puts texts one after another, with Between in between. Numbers and names can be wired in too.'
  readonly order = 250
  readonly inputs = [dataIn('between', 'Between', 'string', { default: { kind: 'string', value: '' }, hint: ', ' }), ...TEXTS.inputs]
  readonly variadic = TEXTS.variadic
  readonly outputs = [dataOut('text', 'Text', 'string')]

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const texts = TEXTS.idsOf(io).map((id) => strOf(io.input(id)))
    return { text: { kind: 'string', value: texts.filter((t) => t !== '').join(strOf(io.input('between'))) } }
  }
}

registerLogicNode(new JoinTextNode(), 'builtin')

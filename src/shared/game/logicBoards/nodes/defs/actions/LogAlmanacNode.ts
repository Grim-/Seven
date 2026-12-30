import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { tell } from '../../parts'
import { strOf } from '../../read'

class LogAlmanacNode extends LogicNodeDef {
  readonly id = 'logic_log_almanac'
  readonly label = 'Log Almanac'
  readonly groupId = 'actions'
  readonly subgroupId = 'world'
  readonly icon = 'BookOpen'
  readonly tone = 'ok' as const
  readonly description = 'Record a permanent entry in the World Almanac & Chronicle.'
  readonly order = 623
  readonly pieces = ['world.logAlmanac']
  readonly inputs = [
    execIn(),
    dataIn('text', 'Entry Text', 'string', { default: { kind: 'string', value: '' } })
  ]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    tell(io, io.env.services.logAlmanac(strOf(io.input('text')).trim()))
    io.fire('next')
  }
}

registerLogicNode(new LogAlmanacNode(), 'builtin')

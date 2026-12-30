import { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'
import { tell } from '../../parts'
import { strOf } from '../../read'

class InvokeStoryboardNode extends LogicNodeDef {
  readonly id = 'logic_invoke_storyboard'
  readonly label = 'Invoke Storyboard'
  readonly groupId = 'boards'
  readonly subgroupId = 'boards'
  readonly icon = 'Film'
  readonly tone = 'ok' as const
  readonly description = 'Launch a narrative Storyboard from this Logic Board cleanly without coupling.'
  readonly order = 421
  readonly pieces = ['world.openStoryboard']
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
      tell(io, io.env.services.invokeStoryboard(id))
    }
    io.fire('done')
  }
}

registerLogicNode(new InvokeStoryboardNode(), 'builtin')

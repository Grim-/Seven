import { LogicNodeDef, execIn, registerLogicNode, type LogicNodeIO } from '../../../../../extensions/logicBoards/nodes'

class StopLoopNode extends LogicNodeDef {
  readonly id = 'logic_stop_loop'
  readonly label = 'Stop Loop'
  readonly groupId = 'logic'
  readonly subgroupId = 'loops'
  readonly icon = 'OctagonX'
  readonly tone = 'alert' as const
  readonly description = 'Ends the loop it is in straight away; the loop goes on to its After All.'
  readonly order = 404.2
  readonly inputs = [execIn()]

  execute(io: LogicNodeIO): void {
    const stopped = io.stopLoop()
    if (!stopped) io.issue('Stop Loop is not inside a loop')
    io.note(stopped ? 'Stopped the loop' : 'Stop Loop: no loop to stop', stopped ? 'info' : 'fail')
  }
}

registerLogicNode(new StopLoopNode(), 'builtin')

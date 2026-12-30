import type { LogicNodeIO, LogicSteps } from '../../src/shared/extensions/logicBoards/nodes'
import type { LogicEvalOptions } from '../../src/shared/game/logicBoards/evaluate'
import type { PlacedGraphDoc, PlacedNodeDoc } from '../../src/shared/graphTypes'

const { LogicNodeDef, dataIn, execIn, execOut, registerLogicNode } = await import('../../src/shared/extensions/logicBoards/nodes')

type Wire = `${string}.${string}>${string}.${string}`

/** A board written as its nodes (`id: [kind, params]`) and wires (`root.exec>roll.exec`). */
export function board(nodes: Record<string, readonly [kind: string, params?: Record<string, unknown>]>, wires: readonly Wire[]): PlacedGraphDoc<PlacedNodeDoc> {
  return {
    nodes: Object.entries(nodes).map(([id, [kind, params]]) => ({ id, kind, params: params ?? {}, position: { x: 0, y: 0 } })),
    edges: wires.map((wire, i) => {
      const [from, to] = wire.split('>')
      const end = (s: string): [string, string] => [s.slice(0, s.indexOf('.')), s.slice(s.indexOf('.') + 1)]
      const [fromNodeId, fromPort] = end(from)
      const [toNodeId, toPort] = end(to)
      return { id: `e${i}`, fromNodeId, fromPort, toNodeId, toPort }
    })
  } as unknown as PlacedGraphDoc<PlacedNodeDoc>
}

/** What each `test_probe` step read, in order. */
export const probed: { node: string; value: unknown }[] = []

class ProbeNode extends LogicNodeDef {
  readonly id = 'test_probe'
  readonly label = 'Probe'
  readonly groupId = 'logic'
  readonly description = 'Keeps the number it reads.'
  readonly inputs = [execIn(), dataIn('value', 'Value', 'float')]
  readonly outputs = [execOut()]

  execute(io: LogicNodeIO): void {
    const value = io.input('value')
    probed.push({ node: io.nodeId, value: value?.kind === 'number' ? value.lanes[0] : null })
    io.fire('next')
  }
}

/** Work a `test_wait` step waits for, by node id. */
export const waits = new Map<string, () => Promise<unknown>>()

class WaitNode extends LogicNodeDef {
  readonly id = 'test_wait'
  readonly label = 'Wait'
  readonly groupId = 'logic'
  readonly description = 'Waits, then goes on.'
  readonly inputs = [execIn()]
  readonly outputs = [execOut('done', 'Done'), execOut('failed', 'Failed')];

  *execute(io: LogicNodeIO): LogicSteps {
    try {
      yield waits.get(io.nodeId)!()
    } catch {
      io.fire('failed')
      return
    }
    io.fire('done')
  }
}

class StopNode extends LogicNodeDef {
  readonly id = 'test_stop'
  readonly label = 'Stop'
  readonly groupId = 'logic'
  readonly description = 'Stops the loop it is in.'
  readonly inputs = [execIn()]

  execute(io: LogicNodeIO): void {
    io.stopLoop()
  }
}

registerLogicNode(new ProbeNode(), 'test')
registerLogicNode(new WaitNode(), 'test')
registerLogicNode(new StopNode(), 'test')

export type BoardOptions = Omit<LogicEvalOptions, 'services'>

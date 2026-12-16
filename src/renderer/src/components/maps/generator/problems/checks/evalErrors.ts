import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { registerMapGenGraphCheck, type MapGenGraphProblem } from '../registry'

registerMapGenGraphCheck({
  id: 'eval-errors',
  order: 30,
  check: (graph, run) =>
    graph.nodes.flatMap((node): MapGenGraphProblem[] =>
      mapNodeRegistry.get(node.kind)
        ? (run?.nodes.get(node.id)?.issues ?? []).map((message, i) => ({ key: `eval:${node.id}:${i}`, severity: 'error', message, nodeId: node.id }))
        : []
    )
})

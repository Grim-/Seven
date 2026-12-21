import { registerGraphCheck } from '../registry'

registerGraphCheck({
  id: 'eval-errors',
  order: 30,
  check: (graph, run, nodes) =>
    graph.nodes.flatMap((node) =>
      nodes.get(node.kind)
        ? (run?.nodes.get(node.id)?.issues ?? []).map((message, i) => ({ key: `eval:${node.id}:${i}`, severity: 'error' as const, message, nodeId: node.id }))
        : []
    )
})

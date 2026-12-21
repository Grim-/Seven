import { removeNode } from '@shared/graphTypes'
import { registerGraphCheck } from '../registry'

registerGraphCheck({
  id: 'missing-nodes',
  order: 0,
  check: (graph, _run, nodes) =>
    graph.nodes
      .filter((n) => !nodes.get(n.kind))
      .map((n) => ({
        key: `missing:${n.id}`,
        severity: 'error' as const,
        message: `“${n.label || n.kind}” is a node type that no longer exists; nothing flows through it.`,
        nodeId: n.id,
        fixes: [{ label: 'Remove node', apply: (g) => removeNode(g, n.id) }]
      }))
})

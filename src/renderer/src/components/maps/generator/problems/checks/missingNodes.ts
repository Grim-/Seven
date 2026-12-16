import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { removeNode } from '@shared/mapGen/nodes/graph'
import { registerMapGenGraphCheck } from '../registry'

registerMapGenGraphCheck({
  id: 'missing-nodes',
  order: 0,
  check: (graph) =>
    graph.nodes
      .filter((n) => !mapNodeRegistry.get(n.kind))
      .map((n) => ({
        key: `missing:${n.id}`,
        severity: 'error' as const,
        message: `“${n.label || n.kind}” is a node type that no longer exists; nothing flows through it.`,
        nodeId: n.id,
        fixes: [{ label: 'Remove node', apply: (g) => removeNode(g, n.id) }]
      }))
})

import { graphTypeRegistry, nodeInputs, splitPort, wireTarget } from '@shared/graphTypes'
import { registerGraphCheck } from '../registry'

/** Inputs with no wire and nothing to stand in for one (no default, no control to set it with). */
registerGraphCheck({
  id: 'unwired-inputs',
  order: 20,
  check: (graph, _run, nodes) =>
    graph.nodes.flatMap((n) => {
      const def = nodes.get(n.kind)
      if (!def) return []
      const fed = new Set(graph.edges.filter((e) => e.toNodeId === n.id).map((e) => splitPort(wireTarget(nodes, graph, e) ?? '')[0]))
      return nodeInputs(def, n.params)
        .filter((p) => !p.optional && !p.default && !graphTypeRegistry.get(p.type.type)?.widget && !fed.has(p.id))
        .map((p) => ({
          key: `unwired:${n.id}:${p.id}`,
          severity: 'warning' as const,
          message: `${n.label || def.label} needs something wired into “${p.label}”.`,
          nodeId: n.id
        }))
    })
})

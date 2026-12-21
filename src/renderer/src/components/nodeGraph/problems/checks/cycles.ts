import { removeEdge, type GraphEdgeDoc, type PlacedGraphDoc } from '@shared/graphTypes'
import { registerGraphCheck } from '../registry'

/** The first wire that closes a loop (found depth-first), if any. */
function loopEdge(graph: PlacedGraphDoc): GraphEdgeDoc | null {
  const state = new Map<string, 'open' | 'done'>()
  const visit = (id: string): GraphEdgeDoc | null => {
    state.set(id, 'open')
    for (const e of graph.edges.filter((edge) => edge.fromNodeId === id)) {
      const s = state.get(e.toNodeId)
      if (s === 'open') return e
      if (!s) {
        const found = visit(e.toNodeId)
        if (found) return found
      }
    }
    state.set(id, 'done')
    return null
  }
  for (const n of graph.nodes) {
    if (state.has(n.id)) continue
    const found = visit(n.id)
    if (found) return found
  }
  return null
}

registerGraphCheck({
  id: 'cycles',
  order: 40,
  check: (graph) => {
    const e = loopEdge(graph)
    if (!e) return []
    return [
      {
        key: `loop:${e.id}`,
        severity: 'error',
        message: 'Wires form a loop, so the nodes in it can never finish.',
        nodeId: e.toNodeId,
        fixes: [{ label: 'Cut the loop wire', apply: (g) => removeEdge(g, e.id) }]
      }
    ]
  }
})

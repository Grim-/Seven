import { inputPartType, nodeInputs, splitPort } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { outputType, removeEdge, wireFit, wireTarget } from '@shared/mapGen/nodes/graph'
import { registerMapGenGraphCheck, type MapGenGraphProblem } from '../registry'

registerMapGenGraphCheck({
  id: 'broken-wires',
  order: 10,
  check: (graph, run) => {
    const problems: MapGenGraphProblem[] = []
    const nodes = new Map(graph.nodes.map((n) => [n.id, n]))
    for (const e of graph.edges) {
      const from = nodes.get(e.fromNodeId)
      const to = nodes.get(e.toNodeId)
      const fixes = [{ label: 'Remove wire', apply: (g: typeof graph) => removeEdge(g, e.id) }]
      if (!from || !to) {
        problems.push({ key: `dangling:${e.id}`, severity: 'warning', message: 'A wire points at a node that is gone.', fixes })
        continue
      }
      const fromDef = mapNodeRegistry.get(from.kind)
      const toDef = mapNodeRegistry.get(to.kind)
      const port = wireTarget(graph, e)
      const fromName = from.label || fromDef?.label
      const toName = to.label || toDef?.label
      if (fromDef && !outputType(graph, from.id, e.fromPort, run)) {
        const [base] = splitPort(e.fromPort)
        problems.push({ key: `badout:${e.id}`, severity: 'error', message: `${fromName} has no output “${base}” any more.`, nodeId: from.id, fixes })
        continue
      }
      const [base, part] = port ? splitPort(port) : [undefined, null]
      const input = toDef && base ? nodeInputs(toDef, to.params).find((i) => i.id === base) : undefined
      if (toDef && (!input || (part && !inputPartType(input, part)))) {
        problems.push({ key: `badin:${e.id}`, severity: 'error', message: `${toName} has no input “${port ?? ''}” any more.`, nodeId: to.id, fixes })
        continue
      }
      const reason = input && port ? wireFit(graph, from.id, e.fromPort, to.id, port, run) : null
      if (reason && input) {
        problems.push({
          key: `mismatch:${e.id}`,
          severity: 'error',
          message: `${toName} “${input.label}” can't take what ${fromName} gives: ${reason}`,
          nodeId: to.id,
          fixes
        })
      }
    }
    return problems
  }
})

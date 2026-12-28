import {
  EXPOSED_PORTS_KEY,
  exposedPorts,
  inlineKey,
  newPropertyId,
  nodeInputs,
  nodeOutputs,
  PROPERTY_PARAM,
  valueNodeFor,
  type GraphProperty
} from '../graphTypes'
import { mapNodeRegistry } from '../extensions/mapGen/nodes'
import type { MapGraph, MapGraphNode } from '../mapGraphs'

/** What moving a graph's ticked inputs did: the graph after, each input moved, and each it could not move (and why). */
export interface ExposedInputsMove {
  graph: MapGraph
  moved: string[]
  left: string[]
}

const isGraph = (v: unknown): v is MapGraph => typeof v === 'object' && v !== null && Array.isArray((v as MapGraph).nodes) && Array.isArray((v as MapGraph).edges)

/** The node ticks of inputs (not outputs) a graph still has, graphs carried in its nodes' settings included. */
export function tickedInputs(graph: MapGraph): { node: MapGraphNode; port: string }[] {
  return graph.nodes.flatMap((node) => {
    const def = mapNodeRegistry.get(node.kind)
    const inner = Object.values(node.params).filter(isGraph).flatMap(tickedInputs)
    if (!def) return inner
    const outputs = new Set(nodeOutputs(def, node.params, graph).map((o) => o.id))
    const inputs = new Set(nodeInputs(def, node.params).map((i) => i.id))
    return [...exposedPorts(node.params).filter((id) => !outputs.has(id) && inputs.has(id)).map((port) => ({ node, port })), ...inner]
  })
}

/**
 * `graph` with each input its nodes tick as exposed (the old way to show an input where the graph is run) made into
 * an exposed property of its type, named after the input and starting at its value, given by a Value node bound to it
 * and wired into that input. Output ticks stay. An input that is wired, or whose type has no Value node, keeps its tick
 * and is listed in `left`. Graphs carried in its nodes' settings are moved too.
 */
export function moveExposedInputs(graph: MapGraph): ExposedInputsMove {
  const moved: string[] = []
  const left: string[] = []
  let next: MapGraph = { ...graph, nodes: [...graph.nodes], edges: [...graph.edges], properties: [...(graph.properties ?? [])] }
  const defs = mapNodeRegistry.list()
  const taken = new Set(graph.nodes.map((n) => n.id))
  const freshId = (base: string) => {
    let id = base
    for (let i = 2; taken.has(id); i++) id = `${base}_${i}`
    taken.add(id)
    return id
  }
  for (const node of graph.nodes) {
    const params = Object.fromEntries(
      Object.entries(node.params).map(([k, v]) => {
        if (!isGraph(v)) return [k, v]
        const inner = moveExposedInputs(v)
        moved.push(...inner.moved.map((m) => `${graph.name} → ${m}`))
        left.push(...inner.left.map((m) => `${graph.name} → ${m}`))
        return [k, inner.graph]
      })
    )
    const def = mapNodeRegistry.get(node.kind)
    const ticks = def ? tickedInputs({ ...graph, nodes: [{ ...node, params }], edges: [] }).filter((t) => t.node.id === node.id) : []
    const kept = new Set(exposedPorts(params))
    let y = node.y
    for (const { port } of ticks) {
      const spec = def && nodeInputs(def, params).find((i) => i.id === port)
      const where = `${graph.name}: ${node.label || def?.label || node.kind} ${spec?.label ?? port}`
      const value = spec && valueNodeFor(defs, spec.type.type)
      if (!spec || !value) {
        left.push(`${where} (no Value node for its type)`)
        continue
      }
      if (graph.edges.some((e) => e.toNodeId === node.id && e.toPort === port)) {
        left.push(`${where} (something is wired into it)`)
        continue
      }
      const id = newPropertyId(next, spec.label)
      const property: GraphProperty = {
        id,
        name: spec.label,
        type: spec.type.type,
        exposed: true,
        ...(params[inlineKey(port)] !== undefined ? { value: params[inlineKey(port)] } : {}),
        ...(spec.hint ? { hint: spec.hint } : {}),
        ...(spec.span ? { span: spec.span } : {})
      }
      const valueNode: MapGraphNode = { id: freshId(`n_${id}`), kind: value.id, params: { [PROPERTY_PARAM]: id }, x: node.x - 240, y }
      y += 90
      next = {
        ...next,
        properties: [...(next.properties ?? []), property],
        nodes: [...next.nodes, valueNode],
        edges: [...next.edges, { id: freshId(`e_${id}`), fromNodeId: valueNode.id, fromPort: 'value', toNodeId: node.id, toPort: port }]
      }
      kept.delete(port)
      moved.push(where)
    }
    const { [EXPOSED_PORTS_KEY]: _ticks, ...rest } = params
    const changed: MapGraphNode = { ...node, params: kept.size ? { ...rest, [EXPOSED_PORTS_KEY]: [...kept] } : rest }
    next = { ...next, nodes: next.nodes.map((n) => (n.id === node.id ? changed : n)) }
  }
  if (!next.properties?.length) delete next.properties
  return { graph: next, moved, left }
}

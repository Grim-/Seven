import { exposedPortId, exposedPorts, nodeOutputs, portType, type MapOutputSpec } from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import type { MapGraphNode } from '@shared/mapGraphs'
import { outputType, type MapGraph } from './graph'
import { outputNodeOf } from './result'

const ANY = portType('any')

/** A node's name in its graph, for telling apart two exposed ports of the same name. */
const titleOf = (node: MapGraphNode) => node.label?.trim() || mapNodeRegistry.get(node.kind)?.label || node.kind

/**
 * Port labels: a node the author named gives its name (with the port's when it exposes more than one);
 * otherwise the port's own label, with the node's name first when two ports would share it.
 */
export function labelled<T extends { label: string }>(ports: { node: MapGraphNode; spec: T }[]): T[] {
  const perNode = new Map<string, number>()
  for (const p of ports) perNode.set(p.node.id, (perNode.get(p.node.id) ?? 0) + 1)
  const named = ports.map((p) => {
    const own = p.node.label?.trim()
    return own ? ((perNode.get(p.node.id) ?? 0) > 1 ? `${own} ${p.spec.label}` : own) : p.spec.label
  })
  const count = new Map<string, number>()
  for (const label of named) count.set(label, (count.get(label) ?? 0) + 1)
  return ports.map((p, i) => ({ ...p.spec, label: (count.get(named[i]) ?? 0) > 1 ? `${titleOf(p.node)} ${named[i]}` : named[i] }))
}

/** The outputs a graph gives: its Map Output's results, then each exposed output of its nodes. */
export function exposedOutputs(graph: MapGraph): { node: MapGraphNode; port: string; spec: MapOutputSpec }[] {
  const end = outputNodeOf(graph)
  return graph.nodes.flatMap((node) => {
    const def = mapNodeRegistry.get(node.kind)
    if (!def) return []
    const exposed = node.id === end?.id ? null : exposedPorts(node.params)
    return nodeOutputs(def, node.params, graph)
      .filter((spec) => !exposed || exposed.includes(spec.id))
      .map((spec) => ({ node, port: spec.id, spec: { ...spec, id: exposedPortId(node.id, spec.id), type: outputType(graph, node.id, spec.id, null) ?? spec.type ?? ANY } }))
  })
}

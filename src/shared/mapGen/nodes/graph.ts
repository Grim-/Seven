import {
  graphTypeRegistry,
  inputPartType,
  modeKey,
  nodeInputs,
  nodeOutputs,
  nodeParams,
  resolveWire,
  splitPort,
  valueParts,
  type GraphEdgeDoc,
  type GraphRun,
  type PortType
} from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'

import type { MapGraph, MapGraphNode } from '@shared/mapGraphs'
export type { MapGraph, MapGraphNode }

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`

/** A new node of `kind` with its default settings (plus `params`) at `at`. */
export function makeNode(kind: string, at: { x: number; y: number }, params: Record<string, unknown> = {}): MapGraphNode {
  const def = mapNodeRegistry.get(kind)
  return { id: newId('n'), kind, x: Math.round(at.x), y: Math.round(at.y), params: { ...(def ? nodeParams(def, params) : params) } }
}

export const newEdge = (fromNodeId: string, fromPort: string, toNodeId: string, toPort: string): GraphEdgeDoc => ({
  id: newId('e'),
  fromNodeId,
  fromPort,
  toNodeId,
  toPort
})

export function removeNode(graph: MapGraph, nodeId: string): MapGraph {
  return {
    ...graph,
    nodes: graph.nodes.filter((n) => n.id !== nodeId),
    edges: graph.edges.filter((e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId)
  }
}

export const removeEdge = (graph: MapGraph, edgeId: string): MapGraph => ({ ...graph, edges: graph.edges.filter((e) => e.id !== edgeId) })

export const addNode = (graph: MapGraph, node: MapGraphNode): MapGraph => ({ ...graph, nodes: [...graph.nodes, node] })

/**
 * Splits `edge` with a new node of `kind`: the old source feeds the node's first input and the node's
 * first output feeds the old target port. The node sits halfway along the wire.
 */
export function insertNodeOnEdge(graph: MapGraph, edge: GraphEdgeDoc, kind: string): MapGraph {
  const def = mapNodeRegistry.get(kind)
  const from = graph.nodes.find((n) => n.id === edge.fromNodeId)
  const to = graph.nodes.find((n) => n.id === edge.toNodeId)
  const node = makeNode(kind, { x: ((from?.x ?? 0) + (to?.x ?? 0)) / 2, y: ((from?.y ?? 0) + (to?.y ?? 0)) / 2 + 120 })
  const input = def ? nodeInputs(def, node.params)[0] : undefined
  const output = def ? nodeOutputs(def, node.params)[0] : undefined
  if (!from || !to || !input || !output) return graph
  return {
    ...graph,
    nodes: [...graph.nodes, node],
    edges: [
      ...graph.edges.filter((e) => e.id !== edge.id),
      newEdge(edge.fromNodeId, edge.fromPort, node.id, input.id),
      newEdge(node.id, output.id, edge.toNodeId, edge.toPort ?? wireTarget(graph, edge) ?? '')
    ]
  }
}

/** A spot to the right of everything in the graph, at the graph's mean height. */
export function freeSpotRightOf(graph: MapGraph): { x: number; y: number } {
  if (!graph.nodes.length) return { x: 0, y: 0 }
  const maxX = Math.max(...graph.nodes.map((n) => n.x))
  return { x: maxX + 300, y: graph.nodes.reduce((sum, n) => sum + n.y, 0) / graph.nodes.length }
}

/** The input a wire goes into (a wire with no port goes into the node's first input). */
export function wireTarget(graph: MapGraph, edge: GraphEdgeDoc): string | undefined {
  if (edge.toPort) return edge.toPort
  const node = graph.nodes.find((n) => n.id === edge.toNodeId)
  const def = node ? mapNodeRegistry.get(node.kind) : undefined
  return def && node ? nodeInputs(def, node.params)[0]?.id : undefined
}

/**
 * The type an output (or `output.part`) carries: its declared type, narrowed by the node's
 * `outputTypes` from what is wired into it, and a part's type from the value it last gave (or its
 * type's own unfolding). Null when the node has no such output.
 */
export function outputType(graph: MapGraph, nodeId: string, port: string, run: GraphRun | null, seen = new Set<string>()): PortType | null {
  const node = graph.nodes.find((n) => n.id === nodeId)
  const def = node ? mapNodeRegistry.get(node.kind) : undefined
  if (!node || !def) return null
  const [base, part] = splitPort(port)
  const spec = nodeOutputs(def, node.params).find((o) => o.id === base)
  if (!spec) return null
  let type = spec.type
  if (def.outputTypes && !seen.has(nodeId)) {
    const inner = new Set(seen).add(nodeId)
    const inputs: Record<string, PortType | null> = {}
    for (const input of nodeInputs(def, node.params)) {
      const into = graph.edges.filter((e) => e.toNodeId === nodeId && splitPort(wireTarget(graph, e) ?? '')[0] === input.id)
      const wire = into.find((e) => wireTarget(graph, e) === input.id)
      if (wire) {
        inputs[input.id] = outputType(graph, wire.fromNodeId, wire.fromPort, run, inner)
        continue
      }
      // Only parts wired (`range.x`): the input's own type, per cell when any part arrives per cell.
      const parts = into.map((e) => outputType(graph, e.fromNodeId, e.fromPort, run, inner))
      inputs[input.id] = parts.length ? { ...input.type, rank: parts.some((t) => t?.rank === 'field') ? 'field' : 'value' } : null
    }
    type = def.outputTypes(inputs, node.params)[base] ?? type
  }
  if (!part) return type
  const value = run?.nodes.get(nodeId)?.outputs[base]
  const fromValue = value ? valueParts(value).find((p) => p.id === part)?.type : undefined
  if (fromValue) return fromValue
  const typeDef = graphTypeRegistry.get(type.type)
  const unfolded = typeDef?.unfolds?.find((u) => u.id === part)
  if (unfolded) return { type: unfolded.type, rank: type.rank }
  return typeDef?.parts?.includes(part) || typeDef?.reductions?.includes(part) ? { type: 'float', rank: type.rank } : null
}

/** The type an input takes, with its Code / Ramp mode. */
export function inputType(graph: MapGraph, nodeId: string, port: string): PortType | null {
  const node = graph.nodes.find((n) => n.id === nodeId)
  const def = node ? mapNodeRegistry.get(node.kind) : undefined
  const [base, part] = splitPort(port)
  const spec = def && node ? nodeInputs(def, node.params).find((i) => i.id === base) : undefined
  if (!spec || !node) return null
  // One part of an input (`range.x`, `map.temperature`) takes what its type's part writer says.
  if (part) return inputPartType(spec, part)
  const mode = node.params[modeKey(port)]
  return mode === 'code' || mode === 'ramp' ? { ...spec.type, mode } : spec.type
}

/** Whether a wire from `fromPort` reaches `toPort` as something the input can use; the resolver's reason when not. */
export function wireFit(graph: MapGraph, fromNodeId: string, fromPort: string, toNodeId: string, toPort: string, run: GraphRun | null): string | null {
  const from = outputType(graph, fromNodeId, fromPort, run)
  const to = inputType(graph, toNodeId, toPort)
  if (!from || !to) return null
  const fit = resolveWire(from, to)
  return fit.fit === 'rejected' ? fit.reason : null
}

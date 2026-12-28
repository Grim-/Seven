import {
  addNode,
  freeSpotRightOf,
  removeEdge,
  removeNode,
  inlineKey,
  inputType as inputTypeIn,
  makePlacedNode,
  newEdge,
  nodeInputs,
  nodeOutputs,
  outputType as outputTypeIn,
  wireFit as wireFitIn,
  wireTarget as wireTargetIn,
  type GraphEdgeDoc,
  type GraphRun,
  type PortType
} from '@shared/graphTypes'
import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'

import type { MapGraph, MapGraphNode } from '@shared/mapGraphs'
export type { MapGraph, MapGraphNode }
export { addNode, freeSpotRightOf, newEdge, removeEdge, removeNode }

/** `graph` making a map of `size`: its starting node's Map Size and its own size (unchanged when it has no starting node). */
export function graphAtSize(graph: MapGraph, size: { width: number; height: number }): MapGraph {
  const entry = graph.nodes.find((n) => mapNodeRegistry.get(n.kind)?.isEntry)
  if (!entry) return graph
  const nodes = graph.nodes.map((n) => (n === entry ? { ...n, params: { ...n.params, [inlineKey('size')]: [size.width, size.height] } } : n))
  return { ...graph, nodes, width: size.width, height: size.height }
}

/** A new map node of `kind` with its default settings (plus `params`) at `at`. */
export const makeNode = (kind: string, at: { x: number; y: number }, params: Record<string, unknown> = {}): MapGraphNode => makePlacedNode(mapNodeRegistry, kind, at, params)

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

/** `wireTarget` / `outputType` / `inputType` / `wireFit` (`@shared/graphTypes/placed`) over map nodes. */
export const wireTarget = (graph: MapGraph, edge: GraphEdgeDoc) => wireTargetIn(mapNodeRegistry, graph, edge)
export const outputType = (graph: MapGraph, nodeId: string, port: string, run: GraphRun | null): PortType | null => outputTypeIn(mapNodeRegistry, graph, nodeId, port, run)
export const inputType = (graph: MapGraph, nodeId: string, port: string): PortType | null => inputTypeIn(mapNodeRegistry, graph, nodeId, port)
export const wireFit = (graph: MapGraph, fromNodeId: string, fromPort: string, toNodeId: string, toPort: string, run: GraphRun | null) =>
  wireFitIn(mapNodeRegistry, graph, fromNodeId, fromPort, toNodeId, toPort, run)

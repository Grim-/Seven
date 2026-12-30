import type { GraphRun } from './evaluate'
import { nodeInputs, nodeOutputs, type GraphNodeSpec, type MapInputSpec } from './graph'
import { inputSpecType, inputType, newEdge, outputType, wireTarget, type NodeLookup, type PlacedGraphDoc } from './placed'
import { resolveWire } from './resolve'
import { graphTypeRegistry, type PortType } from './types'

/** How well a wire suits a port: the same type, one taken as it is, or one it is converted for. */
export const WIRE_RANK = { same: 0, taken: 1, converted: 2 } as const

/** Lower is better; null when the wire is refused. */
export function wireRank(from: PortType, to: PortType): number | null {
  const fit = resolveWire(from, to)
  if (fit.fit === 'rejected') return null
  if (from.type === to.type) return WIRE_RANK.same
  return fit.fit === 'same' ? WIRE_RANK.taken : WIRE_RANK.converted
}

export interface FittingInput {
  input: MapInputSpec
  rank: number
}

/**
 * The inputs of a node a wire carrying `type` can go into, best first, and in the node's own order within each rank.
 * With no type known, every input that takes a wire.
 */
export function fittingInputs(def: GraphNodeSpec, params: Record<string, unknown>, type: PortType | null): FittingInput[] {
  return nodeInputs(def, params)
    .filter((input) => !graphTypeRegistry.get(input.type.type)?.unwired)
    .flatMap((input) => {
      const rank = type ? wireRank(type, inputSpecType(input, params)) : WIRE_RANK.same
      return rank === null ? [] : [{ input, rank }]
    })
    .sort((a, b) => a.rank - b.rank)
}

/** The input a new wire goes into when it was not dropped on one; undefined when the node has none it fits. */
export function wireInput(nodes: NodeLookup, graph: PlacedGraphDoc, fromNodeId: string, fromPort: string, toNodeId: string, run: GraphRun | null): string | undefined {
  const node = graph.nodes.find((n) => n.id === toNodeId)
  const def = node && nodes.get(node.kind)
  return node && def ? fittingInputs(def, node.params, outputType(nodes, graph, fromNodeId, fromPort, run))[0]?.input.id : undefined
}

export interface WireInsertion<G extends PlacedGraphDoc> {
  graph: G
  input: FittingInput
  outPort: string
}

/**
 * `graph` with a node that has no wires put in the middle of a wire; null when that wire can't go both into it and on
 * from it. The wire keeps its place among its port's wires, so a step in an ordered port keeps its number.
 */
export function insertOnWire<G extends PlacedGraphDoc>(nodes: NodeLookup, graph: G, edgeId: string, nodeId: string, run: GraphRun | null): WireInsertion<G> | null {
  const at = graph.edges.findIndex((e) => e.id === edgeId)
  const edge = graph.edges[at]
  const node = graph.nodes.find((n) => n.id === nodeId)
  const def = node && nodes.get(node.kind)
  if (!edge || !node || !def || graph.edges.some((e) => e.fromNodeId === nodeId || e.toNodeId === nodeId)) return null

  const from = outputType(nodes, graph, edge.fromNodeId, edge.fromPort, run)
  const target = wireTarget(nodes, graph, edge)
  const to = target ? inputType(nodes, graph, edge.toNodeId, target) : null
  if (!from || !target || !to) return null

  for (const input of fittingInputs(def, node.params, from)) {
    const into = { ...edge, toNodeId: nodeId, toPort: input.input.id }
    // What the node gives can follow from what goes into it, so its outputs are read with that wire in.
    const wired: G = { ...graph, edges: graph.edges.map((e) => (e.id === edgeId ? into : e)) }
    const outputs = nodeOutputs(def, node.params, wired)
      .flatMap((o) => {
        const type = outputType(nodes, wired, nodeId, o.id, run)
        const rank = type ? wireRank(type, to) : null
        return rank === null ? [] : [{ id: o.id, rank }]
      })
      .sort((a, b) => a.rank - b.rank)
    if (!outputs.length) continue
    const onward = newEdge(nodeId, outputs[0].id, edge.toNodeId, target)
    return { graph: { ...wired, edges: [...wired.edges.slice(0, at + 1), onward, ...wired.edges.slice(at + 1)] }, input, outPort: outputs[0].id }
  }
  return null
}

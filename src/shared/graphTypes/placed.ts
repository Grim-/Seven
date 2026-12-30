import type { GraphEdgeDoc, GraphNodeDoc, GraphNodeSpec, MapInputSpec } from './graph'
import { EDITOR_KEY_PREFIX, EXPOSED_PORTS_KEY, inlineKey, modeKey, nodeInputs, nodeOutputs } from './graph'
import { inputPartType } from './partWriters'
import { resolveWire } from './resolve'
import { graphTypeRegistry, portTypeLabel, type PortType } from './types'
import { nodeParams, splitPort, type GraphRun } from './evaluate'
import { stableText } from './seed'
import { valueParts } from './parts'
import type { GraphProperty } from './properties'

/** A node as an editor stores it: where it sits on the canvas, and an optional title of its own. */
export interface PlacedNodeDoc extends GraphNodeDoc {
  x: number
  y: number
  label?: string
}

/** A graph as an editor stores it. */
export interface PlacedGraphDoc<N extends PlacedNodeDoc = PlacedNodeDoc> {
  nodes: N[]
  edges: GraphEdgeDoc[]
  properties?: GraphProperty[]
}

/** Where a graph finds the spec of each node kind (a node registry). */
export interface NodeLookup {
  get(kind: string): GraphNodeSpec | undefined
  list?(): readonly GraphNodeSpec[]
}

const evalParamsOf = (params: Record<string, unknown>): Record<string, unknown> => {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || k.startsWith(EDITOR_KEY_PREFIX) || k === EXPOSED_PORTS_KEY) continue
    out[k] = v
  }
  return out
}

/**
 * Stable key of everything in a placed graph that affects evaluation: ignores node positions (`x`, `y`),
 * display `label`s, editor-only `ui:*` flags (settings fold, collapsed, expanded ports), `$exposed` pins,
 * and non-value property metadata so UI interactions never trigger graph re-evaluation or redraws.
 */
export function graphEvalKey(graph: PlacedGraphDoc, extra?: Record<string, unknown>): string {
  return stableText({
    ...(extra ?? {}),
    nodes: graph.nodes.map((n) => ({ id: n.id, kind: n.kind, params: evalParamsOf(n.params) })),
    edges: graph.edges.map((e) => ({ fromNodeId: e.fromNodeId, fromPort: e.fromPort, toNodeId: e.toNodeId, toPort: e.toPort })),
    properties: (graph.properties ?? []).map((p) => ({ id: p.id, type: p.type, value: p.value }))
  })
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d)
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

/** Stored or imported nodes made safe to use; ones with no id or kind are left out. */
export function cleanPlacedNodes(raw: unknown): PlacedNodeDoc[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(isObj)
    .map((n) => ({
      id: str(n.id),
      kind: str(n.kind),
      x: num(n.x, 0),
      y: num(n.y, 0),
      params: isObj(n.params) ? { ...n.params } : {},
      ...(typeof n.label === 'string' ? { label: n.label } : {})
    }))
    .filter((n) => n.id && n.kind)
}

/** Stored or imported wires made safe to use; ones missing an end are left out. */
export function cleanEdges(raw: unknown): GraphEdgeDoc[] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter(isObj)
    .map((e) => ({
      id: str(e.id),
      fromNodeId: str(e.fromNodeId),
      fromPort: str(e.fromPort),
      toNodeId: str(e.toNodeId),
      ...(typeof e.toPort === 'string' ? { toPort: e.toPort } : {})
    }))
    .filter((e) => e.id && e.fromNodeId && e.toNodeId)
}

/** A node with inline port values (`inline`, by port) and settings (`params`): for recipes written in code. */
export const placedNode = (id: string, kind: string, x: number, y: number, inline: Record<string, unknown> = {}, params: Record<string, unknown> = {}): PlacedNodeDoc => ({
  id,
  kind,
  x,
  y,
  params: { ...Object.fromEntries(Object.entries(inline).map(([port, v]) => [inlineKey(port), v])), ...params }
})

/** Wires written `from.port → to.port`; a part of an output is `from.port.part`, a part of an input `to.port.part`. */
export const wires = (...list: string[]): GraphEdgeDoc[] =>
  list.map((w, i) => {
    const [from, to] = w.split('→').map((s) => s.trim().split('.'))
    return { id: `e${i + 1}`, fromNodeId: from[0], fromPort: from.slice(1).join('.'), toNodeId: to[0], toPort: to.slice(1).join('.') }
  })

const newId = (prefix: string) => `${prefix}_${crypto.randomUUID().slice(0, 8)}`

/** A new node of `kind` with its default settings (plus `params`) at `at`. */
export function makePlacedNode(nodes: NodeLookup, kind: string, at: { x: number; y: number }, params: Record<string, unknown> = {}): PlacedNodeDoc {
  const def = nodes.get(kind)
  return { id: newId('n'), kind, x: Math.round(at.x), y: Math.round(at.y), params: { ...(def ? nodeParams(def, params) : params) } }
}

export const newEdge = (fromNodeId: string, fromPort: string, toNodeId: string, toPort: string): GraphEdgeDoc => ({
  id: newId('e'),
  fromNodeId,
  fromPort,
  toNodeId,
  toPort
})

export function removeNode<G extends PlacedGraphDoc>(graph: G, nodeId: string): G {
  return {
    ...graph,
    nodes: graph.nodes.filter((n) => n.id !== nodeId),
    edges: graph.edges.filter((e) => e.fromNodeId !== nodeId && e.toNodeId !== nodeId)
  }
}

export const removeEdge = <G extends PlacedGraphDoc>(graph: G, edgeId: string): G => ({ ...graph, edges: graph.edges.filter((e) => e.id !== edgeId) })

export const addNode = <G extends PlacedGraphDoc>(graph: G, node: G['nodes'][number]): G => ({ ...graph, nodes: [...graph.nodes, node] })

/** A spot to the right of everything in the graph, at the graph's mean height. */
export function freeSpotRightOf(graph: PlacedGraphDoc): { x: number; y: number } {
  if (!graph.nodes.length) return { x: 0, y: 0 }
  const maxX = Math.max(...graph.nodes.map((n) => n.x))
  return { x: maxX + 300, y: graph.nodes.reduce((sum, n) => sum + n.y, 0) / graph.nodes.length }
}

/** The input a wire goes into (a wire with no port goes into the node's first input). */
export function wireTarget(nodes: NodeLookup, graph: PlacedGraphDoc, edge: GraphEdgeDoc): string | undefined {
  if (edge.toPort) return edge.toPort
  const node = graph.nodes.find((n) => n.id === edge.toNodeId)
  const def = node ? nodes.get(node.kind) : undefined
  return def && node ? nodeInputs(def, node.params)[0]?.id : undefined
}

/**
 * The type an output (or `output.part`) carries: its declared type, narrowed by the node's
 * `outputTypes` from what is wired into it, and a part's type from the value it last gave (or its
 * type's own unfolding). Null when the node has no such output.
 */
export function outputType(
  nodes: NodeLookup,
  graph: PlacedGraphDoc,
  nodeId: string,
  port: string,
  run: GraphRun | null,
  seen = new Set<string>()
): PortType | null {
  const node = graph.nodes.find((n) => n.id === nodeId)
  const def = node ? nodes.get(node.kind) : undefined
  if (!node || !def) return null
  const [base, part] = splitPort(port)
  const spec = nodeOutputs(def, node.params, graph).find((o) => o.id === base)
  if (!spec) return null
  let type = spec.type
  if (def.outputTypes && !seen.has(nodeId)) {
    const inner = new Set(seen).add(nodeId)
    const inputs: Record<string, PortType | null> = {}
    for (const input of nodeInputs(def, node.params)) {
      const into = graph.edges.filter((e) => e.toNodeId === nodeId && splitPort(wireTarget(nodes, graph, e) ?? '')[0] === input.id)
      const wire = into.find((e) => wireTarget(nodes, graph, e) === input.id)
      if (wire) {
        inputs[input.id] = outputType(nodes, graph, wire.fromNodeId, wire.fromPort, run, inner)
        continue
      }
      // Only parts wired (`range.x`): the input's own type.
      inputs[input.id] = into.length ? input.type : null
    }
    type = def.outputTypes(inputs, node.params)[base] ?? type
  }
  if (!part) return type
  const value = run?.nodes.get(nodeId)?.outputs[base]
  const fromValue = value ? valueParts(value).find((p) => p.id === part)?.type : undefined
  if (fromValue) return fromValue
  const typeDef = graphTypeRegistry.get(type.type)
  const unfolded = typeDef?.unfolds?.find((u) => u.id === part)
  if (unfolded) return { type: unfolded.type }
  return typeDef?.parts?.includes(part) || typeDef?.reductions?.includes(part) ? { type: 'float' } : null
}

/** The type an input takes on a node with these settings, with its Code / Ramp mode. */
export function inputSpecType(spec: MapInputSpec, params: Record<string, unknown>): PortType {
  const mode = params[modeKey(spec.id)]
  return mode === 'code' || mode === 'ramp' ? { ...spec.type, mode } : spec.type
}

/** The type an input, or a part of one, takes. */
export function inputType(nodes: NodeLookup, graph: PlacedGraphDoc, nodeId: string, port: string): PortType | null {
  const node = graph.nodes.find((n) => n.id === nodeId)
  const def = node ? nodes.get(node.kind) : undefined
  const [base, part] = splitPort(port)
  const spec = def && node ? nodeInputs(def, node.params).find((i) => i.id === base) : undefined
  if (!spec || !node) return null
  // One part of an input (`range.x`, `map.temperature`) takes what its type's part writer says.
  return part ? inputPartType(spec, part) : inputSpecType(spec, node.params)
}

/** Whether a wire from `fromPort` reaches `toPort` as something the input can use; the resolver's reason when not. */
export function wireFit(
  nodes: NodeLookup,
  graph: PlacedGraphDoc,
  fromNodeId: string,
  fromPort: string,
  toNodeId: string,
  toPort: string,
  run: GraphRun | null
): string | null {
  const from = outputType(nodes, graph, fromNodeId, fromPort, run)
  const to = inputType(nodes, graph, toNodeId, toPort)
  if (!from || !to) return null
  const fit = resolveWire(from, to)
  return fit.fit === 'rejected' ? fit.reason : null
}

/** Plain-English note when a valid wire automatically converts types (e.g. `Whole Number → Number`); null when identical or rejected. */
export function wireConversionNote(
  nodes: NodeLookup,
  graph: PlacedGraphDoc,
  fromNodeId: string,
  fromPort: string,
  toNodeId: string,
  toPort: string,
  run: GraphRun | null
): string | null {
  const from = outputType(nodes, graph, fromNodeId, fromPort, run)
  const to = inputType(nodes, graph, toNodeId, toPort)
  if (!from || !to || from.type === to.type) return null
  const fit = resolveWire(from, to)
  if (fit.fit !== 'converted') return null
  return fit.steps[0] ?? `${portTypeLabel(from)} → ${portTypeLabel(to)}`
}

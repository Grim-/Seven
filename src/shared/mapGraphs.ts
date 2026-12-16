import type { GraphEdgeDoc, GraphNodeDoc } from './graphTypes'

export interface MapGraphNode extends GraphNodeDoc {
  x: number
  y: number
  label?: string
}

/** A map generator graph: its nodes, wires, and the size and seed it runs at. Saved ones are library entries (`mapgraph`). */
export interface MapGraph {
  id: string
  name: string
  description?: string
  width: number
  height: number
  seed: string
  nodes: MapGraphNode[]
  edges: GraphEdgeDoc[]
  updatedAt?: number
}

/** Node kind and param of a Subgraph node, and the graph it names. */
export const SUBGRAPH_KIND = 'subgraph'
export const SUBGRAPH_PARAM = 'graph'

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d)
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

/** A stored or imported map graph made safe to use, or null when it is not one. */
export function cleanMapGraph(raw: unknown, fallbackId?: string): MapGraph | null {
  if (!isObj(raw) || !Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) return null
  const nodes: MapGraphNode[] = raw.nodes.filter(isObj).map((n) => ({
    id: str(n.id),
    kind: str(n.kind),
    x: num(n.x, 0),
    y: num(n.y, 0),
    params: isObj(n.params) ? { ...n.params } : {},
    ...(typeof n.label === 'string' ? { label: n.label } : {})
  }))
  const edges: GraphEdgeDoc[] = raw.edges.filter(isObj).map((e) => ({
    id: str(e.id),
    fromNodeId: str(e.fromNodeId),
    fromPort: str(e.fromPort),
    toNodeId: str(e.toNodeId),
    ...(typeof e.toPort === 'string' ? { toPort: e.toPort } : {})
  }))
  return {
    id: str(raw.id, fallbackId ?? ''),
    name: str(raw.name, 'Map Graph'),
    ...(typeof raw.description === 'string' ? { description: raw.description } : {}),
    width: num(raw.width, 64),
    height: num(raw.height, 64),
    seed: str(raw.seed, String(raw.seed ?? '')),
    nodes: nodes.filter((n) => n.id && n.kind),
    edges: edges.filter((e) => e.id && e.fromNodeId && e.toNodeId),
    updatedAt: num(raw.updatedAt, 0)
  }
}

/** Graphs carried inside a node's settings (a Get Map frozen to the graph its map was made from). */
const innerGraphs = (params: Record<string, unknown>): [string, MapGraph][] =>
  Object.entries(params).flatMap(([key, v]) => {
    const g = isObj(v) && Array.isArray(v.nodes) ? cleanMapGraph(v) : null
    return g ? [[key, g] as [string, MapGraph]] : []
  })

/** The graph with each Subgraph node's graph id swapped (an import gives imported graphs new ids), graphs inside it too. */
export const swapSubgraphs = (graph: MapGraph, swap: (id: string) => string): MapGraph => ({
  ...graph,
  nodes: graph.nodes.map((n) => {
    const params = { ...n.params, ...Object.fromEntries(innerGraphs(n.params).map(([key, g]) => [key, swapSubgraphs(g, swap)])) }
    if (n.kind === SUBGRAPH_KIND && typeof params[SUBGRAPH_PARAM] === 'string' && params[SUBGRAPH_PARAM]) params[SUBGRAPH_PARAM] = swap(params[SUBGRAPH_PARAM] as string)
    return { ...n, params }
  })
})

/** Ids of the map graphs a graph runs as Subgraphs, graphs inside it included. */
export const subgraphIds = (graph: MapGraph): string[] => [
  ...new Set(
    graph.nodes.flatMap((n) => [
      ...(n.kind === SUBGRAPH_KIND && str(n.params[SUBGRAPH_PARAM]) ? [str(n.params[SUBGRAPH_PARAM])] : []),
      ...innerGraphs(n.params).flatMap(([, g]) => subgraphIds(g))
    ])
  )
]

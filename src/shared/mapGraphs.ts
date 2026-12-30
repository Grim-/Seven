import { cleanEdges, cleanGraphProperties, cleanPlacedNodes, type GraphEdgeDoc, type GraphProperty, type PlacedNodeDoc } from './graphTypes'
import { cleanTagList } from './tags'

export type MapGraphNode = PlacedNodeDoc

/** A map generator graph: its nodes, wires, and the size and seed it runs at. Saved ones are library entries (`mapgraph`). */
export interface MapGraph {
  id: string
  name: string
  description?: string
  /** What it makes (`island`, `frost`, `arena`); a map made from it starts with these. */
  tags?: string[]
  width: number
  height: number
  seed: string
  nodes: MapGraphNode[]
  edges: GraphEdgeDoc[]
  /** Its settings: what a Subgraph node running it, or a recipe runner, shows and sets. */
  properties?: GraphProperty[]
  updatedAt?: number
}

/** Node kind and param of a Subgraph node, and the graph it names. */
export const SUBGRAPH_KIND = 'subgraph'
export const SUBGRAPH_PARAM = 'graph'

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d)
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)

/** Whether a node's setting is a whole map graph carried inside it. */
export const isMapGraph = (v: unknown): v is MapGraph => isObj(v) && Array.isArray(v.nodes) && Array.isArray(v.edges)

/** A stored or imported map graph made safe to use, or null when it is not one. */
export function cleanMapGraph(raw: unknown, fallbackId?: string): MapGraph | null {
  if (!isObj(raw) || !Array.isArray(raw.nodes) || !Array.isArray(raw.edges)) return null
  const tags = cleanTagList(raw.tags)
  const properties = cleanGraphProperties(raw.properties)
  return {
    id: str(raw.id, fallbackId ?? ''),
    name: str(raw.name, 'Map Graph'),
    ...(typeof raw.description === 'string' ? { description: raw.description } : {}),
    ...(tags.length ? { tags } : {}),
    width: num(raw.width, 64),
    height: num(raw.height, 64),
    seed: str(raw.seed, String(raw.seed ?? '')),
    nodes: cleanPlacedNodes(raw.nodes),
    edges: cleanEdges(raw.edges),
    ...(properties.length ? { properties } : {}),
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

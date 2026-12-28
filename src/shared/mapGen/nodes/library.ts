import { ExtensionRegistry, type RegisteredExtension } from '@shared/extensions/registry'
import { stableText } from '@shared/graphTypes'
import type { MapGraph } from './graph'

/** A map graph other graphs can run as a Subgraph node (built-in recipes, saved graphs, Module graphs). */
export interface MapGraphEntry extends RegisteredExtension {
  readonly id: string
  readonly label: string
  readonly description?: string
  readonly group?: string
  readonly graph: MapGraph
}

export const mapGraphLibrary = new ExtensionRegistry<MapGraphEntry>('mapGraphLibrary')
export const registerMapGraph = (entry: MapGraphEntry) => mapGraphLibrary.register(entry)

/** A graph's content as text: a Subgraph node reruns when the graph it runs changes. */
export const graphContentKey = (graph: MapGraph) =>
  stableText({ nodes: graph.nodes.map(({ x: _x, y: _y, ...n }) => n), edges: graph.edges, properties: graph.properties ?? [] })

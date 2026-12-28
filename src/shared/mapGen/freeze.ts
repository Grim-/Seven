import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import type { MapGraph } from '../mapGraphs'
import type { MapRef } from './mapRef'

/** Get Map param holding the graph a referenced map was made from when it was read (so the reading never loops). */
export const PRIOR_PARAM = 'prior'

/**
 * The graph to store on a map after `graph` is applied to it: each node that reads that same map is frozen
 * to the map's previous graph, so the stored graph makes the same Map again without reading itself.
 */
export function freezeReads(graph: MapGraph, readsTarget: (ref: MapRef) => boolean, prior: MapGraph | undefined): MapGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((n) => {
      const frozen = mapNodeRegistry.get(n.kind)?.freezeReads?.(n.params, readsTarget, prior)
      return frozen && frozen !== n.params ? { ...n, params: frozen } : n
    })
  }
}

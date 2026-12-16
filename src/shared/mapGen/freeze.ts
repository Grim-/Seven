import type { MapGraph } from '../mapGraphs'
import { readMapRef, type MapRef } from './mapRef'

/** Get Map param holding the graph a referenced map was made from when it was read (so the reading never loops). */
export const PRIOR_PARAM = 'prior'

/**
 * The graph to store on a map after `graph` is applied to it: each Get Map that reads that same map is frozen
 * to the map's previous graph, so the stored graph makes the same Map again without reading itself.
 */
export function freezeReads(graph: MapGraph, readsTarget: (ref: MapRef) => boolean, prior: MapGraph | undefined): MapGraph {
  return {
    ...graph,
    nodes: graph.nodes.map((n) => {
      if (n.kind !== 'get_map' || n.params[PRIOR_PARAM]) return n
      const ref = readMapRef(String(n.params.map ?? ''))
      return ref && prior && readsTarget(ref) ? { ...n, params: { ...n.params, [PRIOR_PARAM]: prior } } : n
    })
  }
}

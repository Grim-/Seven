import { mapNodeRegistry } from '@shared/extensions/mapGen/nodes'
import { addNode, freeSpotRightOf, makeNode, wireTarget } from '@shared/mapGen/nodes/graph'
import { registerMapGenGraphCheck } from '../registry'

const OUTPUT_KIND = 'map_output'

registerMapGenGraphCheck({
  id: 'map-output',
  order: 50,
  check: (graph, run) => {
    const outputs = graph.nodes.filter((n) => mapNodeRegistry.get(n.kind)?.isOutput)
    if (outputs.length) {
      return outputs.flatMap((out) => {
        const value = run?.nodes.get(out.id)?.outputs.map
        const wire = graph.edges.find((e) => e.toNodeId === out.id && wireTarget(graph, e) === 'map')
        if (!wire || value?.kind !== 'map' || value.map.tiles.some((c) => c !== 0)) return []
        return [
          {
            key: `no-tiles:${out.id}`,
            severity: 'error' as const,
            message: 'Map Output gets no tiles in the part worked out: no shape there has a Biome or Tile. Give the generator, stamp or path that makes the shape its Biome / Fill.',
            nodeId: out.id,
            fixes: []
          }
        ]
      })
    }
    return [
      {
        key: 'no-output',
        severity: 'error',
        message: 'There is no Map Output node, so nothing can be applied to the map.',
        fixes: mapNodeRegistry.get(OUTPUT_KIND)
          ? [{ label: 'Add Map Output', apply: (g) => addNode(g, makeNode(OUTPUT_KIND, freeSpotRightOf(g))) }]
          : []
      }
    ]
  }
})

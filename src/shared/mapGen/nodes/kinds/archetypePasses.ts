import type { GraphNodeIO, GraphNodePasses, GraphNodeResult, GridArea, MapValue } from '@shared/graphTypes'
import type { MapGeneratorArchetype } from '@shared/extensions/mapGen/registry'
import { PassGrid } from '../chunkEdges'
import { sizeIn } from '../io'

/** A map an archetype laid out once: the Map over any area of it. */
export interface ArchetypePlan {
  over(area: GridArea): MapValue
}

/**
 * The passes of a node made from a map generator archetype: it is laid out once over all of the map (or its own Size),
 * a chunk at a time, with the node's `config`; each part is drawn from that layout and given as `give` says.
 */
export function archetypePasses(
  archetype: () => MapGeneratorArchetype,
  config: (io: GraphNodeIO) => Record<string, unknown>,
  give: (io: GraphNodeIO, map: MapValue) => GraphNodeResult
): GraphNodePasses<GraphNodeIO, ArchetypePlan> {
  return {
    gather: (io) => {
      const { whole } = sizeIn(io)
      return archetype().plan({ width: whole.width, height: whole.height, seed: io.seed, config: config(io), grid: new PassGrid(whole.width, whole.height) })
    },
    give: async (io, planned) => {
      const at = sizeIn(io)
      return give(io, planned.over({ column: at.column, row: at.row, columns: at.width, rows: at.height }))
    }
  }
}

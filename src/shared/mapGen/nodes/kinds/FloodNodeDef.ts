import type { GraphNodeIO, GraphNodePasses, MapInputSpec, MapOutputSpec } from '@shared/graphTypes'
import { MapPassesNodeDef } from '@shared/extensions/mapGen/nodes'
import { gatherFlood, giveFlood, type Flooded, type FloodSettings } from '../basins'
import { MAP_INPUT, fieldIn, fieldValue, floatIn, intIn, numIn } from '../io'
import { FloatPort } from '../ports'

/**
 * A node flooding the low ground of a field: Basin and Depth. A subclass names `fillBasins`'s mode,
 * says what it floods (`floods`), and whether it takes a flood Level.
 */
export abstract class FloodNodeDef extends MapPassesNodeDef {
  readonly group = 'Terrain & Hydrology'
  /** The `fillBasins` mode. */
  abstract readonly mode: 'depressions' | 'below'
  /** What it floods, as the start of a sentence. */
  abstract readonly floods: string
  /** Takes a flood Level. */
  readonly hasLevel: boolean = false

  readonly outputs: readonly MapOutputSpec[] = [
    new FloatPort('basin', 'Basin', { hint: 'The flooded shape: 1 inside, soft at the rim.' }),
    new FloatPort('depth', 'Depth', { hint: 'How deep the flood is at each cell.' })
  ]

  get description(): string {
    return `${this.floods}, and gives the shape: Basin (soft at its rim) and Depth. Wire Keep Near to keep only basins touching it.`
  }

  get inputs(): readonly MapInputSpec[] {
    return [
      { ...MAP_INPUT, hint: 'Map to flood' },
      fieldIn('field', 'Ground', 'Flooded from its low points'),
      fieldIn('seeds', 'Keep Near', 'Keep basins touching this'),
      ...(this.hasLevel ? [floatIn('level', 'Level', 0.3, { min: 0, max: 1, step: 0.01 }, 'Flood line, 0–1', 'Basin')] : []),
      intIn('minArea', 'Min Area', 6, { min: 0, max: 400, step: 1 }, undefined, 'Basin'),
      floatIn('softness', 'Softness', 0.15, { min: 0, max: 1, step: 0.05 }, undefined, 'Basin')
    ]
  }

  private settings(io: GraphNodeIO): FloodSettings {
    return { mode: this.mode, level: numIn(io, 'level', 0.3), minArea: Math.max(0, Math.round(numIn(io, 'minArea', 6))), softness: numIn(io, 'softness', 0.15) }
  }

  /** A basin is filled from its lowest rim, wherever that is: the flood is gathered over all of the map a chunk at a time. */
  readonly passes: GraphNodePasses<GraphNodeIO, Flooded> = {
    gather: (io, read) => gatherFlood(io, read, this.settings(io)),
    give: async (io, gathered, read) => {
      const { mask, depth } = await giveFlood(io, read, this.settings(io), gathered)
      return { basin: fieldValue(io.width, io.height, mask), depth: fieldValue(io.width, io.height, depth) }
    }
  }
}

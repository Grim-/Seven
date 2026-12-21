import { fillBasins } from 'agent_map_gen'
import type { MapInputSpec, GraphNodeIO, GraphNodeResult, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef } from '@shared/extensions/mapGen/nodes'
import { MAP_INPUT, fieldIn, fieldValue, floatIn, gridIn, intIn, numIn, sizeIn } from '../io'
import { channelOr } from '../passKit'
import { FloatPort } from '../ports'

/**
 * A node flooding the low ground of a field: Basin and Depth. A subclass names `fillBasins`'s mode,
 * says what it floods (`floods`), and whether it takes a flood Level.
 */
export abstract class FloodNodeDef extends MapNodeDef {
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

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const src = io.input('in')
    const map = src?.kind === 'map' ? src.map : null
    const { width, height } = sizeIn(io)
    const { mask, depth } = fillBasins({
      width,
      height,
      values: channelOr(io, 'field', map, 'height', width, height),
      mode: this.mode,
      level: numIn(io, 'level', 0.3),
      seeds: gridIn(io, 'seeds', width, height),
      minArea: Math.round(numIn(io, 'minArea', 6)),
      softness: numIn(io, 'softness', 0.15)
    })
    return { basin: fieldValue(width, height, mask), depth: fieldValue(width, height, depth) }
  }
}

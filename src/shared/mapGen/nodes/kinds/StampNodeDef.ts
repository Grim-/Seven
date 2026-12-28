import { generateTerrainStamp } from 'agent_map_gen'
import type { MapInputSpec, GraphNodeIO, GraphNodeLook, GraphNodeResult, MapOutputSpec } from '@shared/graphTypes'
import { MapNodeDef } from '@shared/extensions/mapGen/nodes'
import { fieldValue, notPlaced, numIn, pickIn, rangeIn, vec2In } from '../io'
import { FloatPort } from '../ports'

/**
 * A stamp shape at its own size (put on a map with Place Stamp). A subclass names the generator's
 * shape (`shape`) and says what it is for (`does`).
 */
export abstract class StampNodeDef extends MapNodeDef {
  readonly group = 'Stamps'
  readonly seeded = true
  /** The terrain stamp shape `generateTerrainStamp` draws. */
  abstract readonly shape: string
  /** What the shape is for, in a sentence. */
  abstract readonly does: string

  readonly inputs: readonly MapInputSpec[] = [
    vec2In('size', 'Stamp Size', [24, 24], { min: 4, max: 128, step: 1 }, 'Width and height in tiles.', 'Stamp'),
    rangeIn('roughness', 'Edge Roughness', [0.2, 0.45], { min: 0, max: 1, step: 0.05 }, 'Noise'),
    rangeIn('scale', 'Noise Freq', [0.1, 0.2], { min: 0.02, max: 0.5, step: 0.01 }, 'Noise')
  ]
  readonly outputs: readonly MapOutputSpec[] = [new FloatPort('mask', 'Stamp', { hint: 'The shape at its own size, 1 inside.' })]
  /** A stamp is a shape at its own size, not laid over the map. */
  readonly placed = notPlaced
  readonly look: GraphNodeLook = { picture: 'mask' }

  get description(): string {
    return `${this.does} A shape at its own size; put it on the map with Place Stamp.`
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const w = Math.max(1, Math.round(numIn(io, 'size', 24, 0)))
    const h = Math.max(1, Math.round(numIn(io, 'size', w, 1)))
    const stamp = generateTerrainStamp({ shape: this.shape, width: w, height: h, seed: io.seed + 419, roughness: pickIn(io, 'roughness', 0.3), scale: pickIn(io, 'scale', 0.14) })
    return { mask: fieldValue(stamp.width, stamp.height, stamp.channels.mask) }
  }
}

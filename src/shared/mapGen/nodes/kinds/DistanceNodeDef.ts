import { binaryOf } from 'agent_map_gen'
import type { MapInputSpec, GraphNodeIO, GraphNodeResult, MapOutputSpec, PortType } from '@shared/graphTypes'
import { MapNodeDef } from '@shared/extensions/mapGen/nodes'
import { euclideanDistance2d } from '../distance'
import { RANGE_HINT, eachField, floatIn, numIn, pickIn, reachOf, vec2In } from '../io'
import { measuredReach } from '../passes'
import { sameAsIn } from '../polyIn'
import { PolyPort } from '../ports'

/**
 * A node measuring distance from a shape's edge (0.5 or more counts as inside). A subclass says what it
 * measures (`does`) and gives `measure`, from whether the cell is inside and its distances to the
 * nearest open and solid cell, as 0–1.
 */
export abstract class DistanceNodeDef extends MapNodeDef {
  readonly group = 'Mask & Shape Ops'
  readonly seeded = true
  /** What the distance means, in a sentence. */
  abstract readonly does: string
  abstract measure(inside: boolean, toOpen: number, toSolid: number, max: number): number

  readonly maxDist = vec2In('maxDist', 'Max Distance', [8, 18], { min: 1, max: 64, step: 1 }, RANGE_HINT)
  readonly inputs: readonly MapInputSpec[] = [
    new PolyPort('in', 'Shape', { hint: 'Number or Map' }),
    this.maxDist,
    floatIn('falloff', 'Falloff', 1, { min: 0.25, max: 3, step: 0.05 }, 'The power the distance is raised to: below 1 rises fast, above 1 slow')
  ]
  readonly outputs: readonly MapOutputSpec[] = [new PolyPort('out', 'Distance', { hint: 'The distance, 0–1, the same type as wired in.' })]

  get description(): string {
    return `${this.does} Each lane of a number, or each continuous channel of a Map, is measured on its own (0.5 or more counts as inside).`
  }

  /** A distance past Max Distance reads as Max Distance, so it reads no further than its longest Max Distance. */
  reach(params: Record<string, unknown>, wired: (port: string) => boolean): number {
    return reachOf(params, wired, this.maxDist)
  }
  readonly passes = measuredReach('maxDist', (largest) => largest, (io) => this.evaluate(io))

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return sameAsIn(inputs, 'out')
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const maxDist = pickIn(io, 'maxDist', 12) || 1e-6
    const falloff = numIn(io, 'falloff', 1)
    const out = eachField(io, io.input('in'), (values, w, h) => {
      const bin = binaryOf(values)
      const toOpen = euclideanDistance2d(bin, w, h, false)
      const toSolid = euclideanDistance2d(bin, w, h, true)
      return Float32Array.from(bin, (b, i) => Math.pow(this.measure(b > 0, toOpen[i], toSolid[i], maxDist), falloff))
    })
    return out ? { out } : {}
  }
}

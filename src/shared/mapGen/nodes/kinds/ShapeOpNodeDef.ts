import type { MapInputSpec, GraphNodeIO, GraphNodeResult, MapOutputSpec, PortType } from '@shared/graphTypes'
import { MapNodeDef } from '@shared/extensions/mapGen/nodes'
import { eachField, intPickIn, reachOf } from '../io'
import { measuredReach } from '../passes'
import { sameAsIn } from '../polyIn'
import { PolyPort, RangePort } from '../ports'

/** The shape a shape node changes. */
export const SHAPE_IN: MapInputSpec = new PolyPort('in', 'Shape', { hint: '1 inside, 0 outside, soft between.' })

/** The shape a shape node gives. */
export const SHAPE_OUT: MapOutputSpec = new PolyPort('out', 'Shape', { hint: 'The changed shape, the same type as wired in.' })

const RADIUS: MapInputSpec = new RangePort('radius', 'Radius', { hint: 'Min–max tiles', default: [1, 3], span: { min: 1, max: 12, step: 1 } })

/**
 * A node that changes a shape (1 inside, 0 outside, soft between): Grow, Outline… A subclass says what it
 * does (`does`), whether it takes a Radius, and gives `run`.
 */
export abstract class ShapeOpNodeDef extends MapNodeDef {
  readonly group = 'Mask & Shape Ops'
  /** What it does to the shape, in a sentence. */
  abstract readonly does: string
  /** Takes a Radius in tiles (a low–high range picked by the seed). */
  readonly hasRadius: boolean = false
  abstract run(values: Float32Array, width: number, height: number, radius: number): Float32Array

  /** It reads as far as its widest Radius (none without one). */
  readonly reach: (params: Record<string, unknown>, wired: (port: string) => boolean) => number = (params, wired) => (this.hasRadius ? reachOf(params, wired, RADIUS) : 0)
  readonly passes = measuredReach(RADIUS.id, (largest) => largest, (io) => this.evaluate(io))

  readonly outputs: readonly MapOutputSpec[] = [SHAPE_OUT]

  get seeded(): boolean {
    return this.hasRadius
  }

  get description(): string {
    return `${this.does} Each lane of a number, or each continuous channel of a Map, is changed on its own.`
  }

  get inputs(): readonly MapInputSpec[] {
    return this.hasRadius ? [SHAPE_IN, RADIUS] : [SHAPE_IN]
  }

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return sameAsIn(inputs, 'out')
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const radius = this.hasRadius ? intPickIn(io, 'radius', 2) : 0
    const out = eachField(io, io.input('in'), (values, w, h) => this.run(values, w, h, radius))
    return out ? { out } : {}
  }
}

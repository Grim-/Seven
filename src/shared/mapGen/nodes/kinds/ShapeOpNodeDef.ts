import { numberValue, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec, type PortType } from '@shared/graphTypes'
import { MapNodeDef } from '@shared/extensions/mapGen/nodes'
import { eachField, intPickIn } from '../io'
import { POLY, sameAsIn } from '../polyIn'

/**
 * A node that changes a shape (1 inside, 0 outside, soft between): Grow, Outline… A subclass says what it
 * does (`does`), whether it takes a Radius, and gives `run`.
 */
export abstract class ShapeOpNodeDef extends MapNodeDef {
  readonly group = 'Modifiers'
  /** What it does to the shape, in a sentence. */
  abstract readonly does: string
  /** Takes a Radius in tiles (a low–high range picked by the seed). */
  readonly hasRadius: boolean = false
  abstract run(values: Float32Array, width: number, height: number, radius: number): Float32Array

  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'out', label: 'Shape', hint: 'The changed shape, the same type as wired in.', type: POLY }]

  get seeded(): boolean {
    return this.hasRadius
  }

  get description(): string {
    return `${this.does} Each lane of a number, or each continuous channel of a Map, is changed on its own.`
  }

  get inputs(): readonly GraphInputSpec[] {
    const shape: GraphInputSpec = { id: 'in', label: 'Shape', hint: '1 inside, 0 outside, soft between.', type: POLY }
    if (!this.hasRadius) return [shape]
    return [shape, { id: 'radius', label: 'Radius', hint: 'Min–max tiles', type: { type: 'vec2', rank: 'value' }, default: numberValue('vec2', [1, 3]), span: { min: 1, max: 12, step: 1 } }]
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

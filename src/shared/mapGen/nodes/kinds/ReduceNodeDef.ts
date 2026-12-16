import { compOver, isGrid, numberValue, type Comp, type GraphInputSpec, type GraphNodeIO, type GraphNodeResult, type GraphOutputSpec, type PortType } from '@shared/graphTypes'
import { MapNodeDef } from '@shared/extensions/mapGen/nodes'

/**
 * A node that turns a value differing per cell into one number per lane (Average, Lowest…). A subclass
 * says what it gives (`does`) and gives `reduce`.
 */
export abstract class ReduceNodeDef extends MapNodeDef {
  readonly group = 'Math'
  /** What the one number is, in a sentence. */
  abstract readonly does: string
  /** The one number from every cell's value. */
  abstract reduce(values: Float32Array): number

  readonly inputs: readonly GraphInputSpec[] = [{ id: 'in', label: 'In', hint: 'Any number type that differs per cell.', type: { type: 'poly', rank: 'any' } }]
  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'out', label: 'Value', hint: 'One number per lane, the same everywhere.', type: { type: 'poly', rank: 'value' } }]

  get description(): string {
    return `${this.does} One number per lane from a value that differs per cell.`
  }

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return inputs.in ? { out: { type: inputs.in.type, rank: 'value' } } : {}
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const v = io.input('in')
    if (v?.kind !== 'number') {
      if (v) io.issue('Takes a number type')
      return {}
    }
    const lanes = v.lanes.map<Comp>((c) => (isGrid(c) ? this.reduce(compOver(c, c.width, c.height)) : c))
    return { out: numberValue(v.type, lanes) }
  }
}

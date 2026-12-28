import { isGrid, numberValue, portType, type Comp, type GraphNodeIO, type GraphNodePasses, type MapInputSpec, type MapOutputSpec, type PortType } from '@shared/graphTypes'
import { MapPassesNodeDef } from '@shared/extensions/mapGen/nodes'
import { gatherFields } from '../passes'
import { PolyPort } from '../ports'

/** What a reduce keeps while it goes over the map: its running value and how many cells it has read. */
interface Folded {
  value: number
  cells: number
}

/**
 * A node that turns a value differing per cell into one number per lane (Average, Lowest…). A subclass says what it
 * gives (`does`), and how to fold every cell into it: `start`, `add` each cell, and `finish` from what was folded.
 * It goes over the map a chunk at a time, so it never holds all of it.
 */
export abstract class ReduceNodeDef extends MapPassesNodeDef {
  readonly group = 'Math'
  /** What the one number is, in a sentence. */
  abstract readonly does: string
  /** The value folding starts from. */
  abstract readonly start: number
  /** The value with one more cell folded in. */
  abstract add(value: number, cell: number): number
  /** The one number from what was folded over `cells` cells; left out, the folded value. */
  finish(value: number, _cells: number): number {
    return value
  }

  readonly inputs: readonly MapInputSpec[] = [new PolyPort('in', 'In', { hint: 'Any number type that differs per cell.' })]
  readonly outputs: readonly MapOutputSpec[] = [new PolyPort('out', 'Value', { hint: 'One number per lane, the same everywhere.' })]

  get description(): string {
    return `${this.does} One number per lane from a value that differs per cell.`
  }

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    return inputs.in ? { out: portType(inputs.in.type) } : {}
  }

  readonly passes: GraphNodePasses<GraphNodeIO, Map<string, Folded>> = {
    gather: (io, read) =>
      gatherFields<Folded>(io, read, 'in', () => ({ value: this.start, cells: 0 }), (kept, values) => {
        for (const cell of values) kept.value = this.add(kept.value, cell)
        kept.cells += values.length
      }),
    give: (io, folded) => {
      const v = io.input('in')
      if (v?.kind !== 'number') {
        if (v) io.issue('Takes a number type')
        return {}
      }
      const lanes = v.lanes.map<Comp>((c, i) => {
        const kept = folded.get(`lane:${i}`)
        return isGrid(c) && kept ? this.finish(kept.value, kept.cells) : c
      })
      return { out: numberValue(v.type, lanes) }
    }
  }
}

import {
  ADDED_INPUTS_KEY,
  mathOver,
  numberValue,
  polyLift,
  type GraphInputSpec,
  type GraphNodeDef,
  type GraphNodeIO,
  type GraphNodeLook,
  type GraphNodeResult,
  type GraphOutputSpec,
  type GraphValue,
  type PortType
} from '@shared/graphTypes'
import { MapNodeDef } from '@shared/extensions/mapGen/nodes'

const ANY: PortType = { type: 'operand', rank: 'any' }
const HINT = 'Number, Tile, Biome or Map'
export const SPAN = { min: -1, max: 1, step: 0.01 }
export const UNIT = { min: 0, max: 1, step: 0.01 }
/** An operand: any Number, Tile, Biome or Map. */
export const operand = (id: string, label: string, def: number, span = SPAN): GraphInputSpec => ({ id, label, hint: HINT, type: ANY, default: numberValue('float', [def]), span })
/** A control of the operation: a Float (a Color counts as its brightness) that never sets the result type. */
export const control = (id: string, label: string, def: number, span = SPAN): GraphInputSpec => ({
  ...operand(id, label, def, span),
  type: { type: 'float', rank: 'any' },
  control: true,
  hint: 'Control (doesn’t change the result type)'
})
export const A = operand('a', 'A', 0)
export const B = operand('b', 'B', 1)
export const IN = operand('in', 'In', 0)

const letter = (index: number) => (index < 26 ? String.fromCharCode(65 + index) : `In ${index + 1}`)

/**
 * A Math node: one operation over numbers, worked over any Number, Tile, Biome or Map wired in. A
 * subclass names its inputs (operands and controls), says what it does (`does`) and gives `apply`;
 * `grows` lets it take any number of extra operands.
 */
export abstract class MathNodeDef extends MapNodeDef {
  readonly group = 'Math'
  /** What the operation does, in a sentence. */
  abstract readonly does: string
  /** Takes any number of extra operands, added on the node. */
  readonly grows: boolean = false
  /** The result for one cell from its inputs in order: operands first, then controls. */
  abstract apply(values: readonly number[]): number

  readonly outputs: readonly GraphOutputSpec[] = [{ id: 'out', label: 'Result', hint: 'The widest type wired in.', type: ANY }]
  readonly look: GraphNodeLook = { types: true, picture: 'out', backdrop: 'out' }

  get description(): string {
    return `${this.does} Its controls never set the result type. Gives the widest type wired in: a Map when any input is one (each cell's Biome picked from the maps), a Tile / Biome when any is one (its continuous channels worked; every cell’s Tile re-resolves from its Biome), else the widest number type, per cell when any input differs per cell.`
  }

  get variadic(): GraphNodeDef['variadic'] {
    return this.grows ? { port: { type: ANY, default: B.default, span: SPAN, hint: HINT }, label: letter, addLabel: 'Input' } : undefined
  }

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    const typeOf = (id: string) => inputs[id] ?? { type: 'float', rank: 'value' as const }
    const controls = new Set(this.inputs.filter((p) => p.control).map((p) => p.id))
    const ids = Object.keys(inputs)
    return { out: polyLift(ids.filter((id) => !controls.has(id)).map(typeOf), ids.filter((id) => controls.has(id)).map(typeOf)) }
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const added = io.param(ADDED_INPUTS_KEY)
    const operandIds = [...this.inputs.filter((p) => !p.control).map((p) => p.id), ...(Array.isArray(added) ? added.filter((v): v is string => typeof v === 'string') : [])]
    const operands = operandIds.map((id) => io.input(id))
    const controls = this.inputs.filter((p) => p.control).map((p) => io.input(p.id))
    if (operands.some((v) => v === null) || controls.some((v) => v === null)) return {}
    const issues: string[] = []
    const out = mathOver(operands as GraphValue[], (v) => this.apply(v), issues, controls as GraphValue[])
    for (const msg of issues) io.issue(msg)
    return out ? { out } : {}
  }
}

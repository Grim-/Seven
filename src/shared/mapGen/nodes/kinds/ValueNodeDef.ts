import {
  graphTypeRegistry,
  numberValue,
  type GraphInputSpec,
  type GraphNodeIO,
  type GraphNodeLook,
  type GraphNodeResult,
  type GraphOutputSpec,
  type GraphValue,
  type PortType
} from '@shared/graphTypes'
import { MapNodeDef } from '@shared/extensions/mapGen/nodes'

const PART = { type: 'float', rank: 'any' } as const

/**
 * A Value node: one value of a type, set on the node or wired in. A type with parts (Vector2 → X, Y;
 * Color → R, G, B, A) is built from them instead: one Number input per part, each set on the node or
 * wired from any number or per-cell field; any wired field makes the whole value per cell (the mirror
 * of an output unfolding into its parts). A subclass gives the type, its default and what it is for.
 */
export abstract class ValueNodeDef extends MapNodeDef {
  readonly group = 'Inputs'
  /** The value's type id. */
  abstract readonly valueType: string
  /** What the value is for, in a sentence. */
  abstract readonly does: string
  /** The value the node holds until it is set or wired. */
  abstract readonly value: GraphValue
  /** The range its control offers. */
  readonly span?: GraphInputSpec['span']
  readonly look: GraphNodeLook = { backdrop: 'value' }

  /** The type's parts, when it is built from them. */
  private get parts(): readonly string[] {
    return graphTypeRegistry.get(this.valueType)?.parts ?? []
  }

  get description(): string {
    return `${this.does} ${this.parts.length ? 'Set each part on the node, or wire any number or field into it.' : 'Set it on the node, or wire one in to pass it on.'}`
  }

  get inputs(): readonly GraphInputSpec[] {
    const type = { type: this.valueType, rank: 'value' as const }
    if (!this.parts.length) return [{ id: 'value', label: 'Value', type, default: this.value, span: this.span }]
    const lanes = this.value.kind === 'number' ? this.value.lanes : []
    return this.parts.map((part, i) => ({
      id: part,
      label: part.toUpperCase(),
      type: PART,
      default: numberValue('float', [typeof lanes[i] === 'number' ? lanes[i] : 0]),
      span: this.span
    }))
  }

  get outputs(): readonly GraphOutputSpec[] {
    return [{ id: 'value', label: this.parts.length ? this.label : 'Value', type: { type: this.valueType, rank: 'value' } }]
  }

  outputTypes(inputs: Readonly<Record<string, PortType | null>>): Partial<Record<string, PortType>> {
    if (!this.parts.length) return {}
    return { value: { type: this.valueType, rank: this.parts.some((p) => inputs[p]?.rank === 'field') ? 'field' : 'value' } }
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    if (!this.parts.length) {
      const value = io.input('value')
      return value ? { value } : {}
    }
    return {
      value: numberValue(
        this.valueType,
        this.parts.map((part) => {
          const v = io.input(part)
          return v?.kind === 'number' ? v.lanes[0] : 0
        })
      )
    }
  }
}

export const ANY_SPAN = { min: -10, max: 10, step: 0.01 }

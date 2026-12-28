import {
  boundProperty,
  graphTypeRegistry,
  inlineKey,
  numberValue,
  propertyOf,
  PROPERTY_PARAM,
  type GraphDoc,
  type MapInputSpec,
  type GraphNodeIO,
  type GraphNodeLook,
  type GraphNodeResult,
  type MapOutputSpec,
  type GraphValue
} from '@shared/graphTypes'
import { MapNodeDef } from '@shared/extensions/mapGen/nodes'
import { FloatPort, RegisteredPort } from '../ports'

/**
 * A Value node: one value of a type, set on the node or wired in. A type with parts (Vector2 → X, Y;
 * Color → R, G, B, A) is built from them instead: one Number input per part, each set on the node or
 * wired from any number or per-cell field. Bound to a graph property of its type it has no inputs: it is
 * named after the property and gives its value. A subclass gives the type, its default and what it is for.
 */
export abstract class ValueNodeDef extends MapNodeDef {
  readonly group = 'Inputs & Values'
  /** The value's type id. */
  abstract readonly valueType: string
  /** What the value is for, in a sentence. */
  abstract readonly does: string
  /** The value the node holds until it is set or wired. */
  abstract readonly value: GraphValue
  /** The range its control offers. */
  readonly span?: MapInputSpec['span']
  readonly look: GraphNodeLook = { backdrop: 'value' }

  /** The type's parts, when it is built from them. */
  private get parts(): readonly string[] {
    return graphTypeRegistry.get(this.valueType)?.parts ?? []
  }

  get description(): string {
    return `${this.does} ${this.parts.length ? 'Set each part on the node, or wire any number or field into it.' : 'Set it on the node, or wire one in to pass it on.'}`
  }

  readonly inputs: readonly MapInputSpec[] = []

  /** Its value set on the node or wired in; none while it is bound to a graph property, which gives the value. */
  inputsFor(params: Record<string, unknown>): readonly MapInputSpec[] {
    if (boundProperty(params)) return []
    if (!this.parts.length) return [new RegisteredPort(this.valueType, 'value', 'Value', { default: this.value, span: this.span })]
    const lanes = this.value.kind === 'number' ? this.value.lanes : []
    return this.parts.map((part, i) => new FloatPort(part, part.toUpperCase(), { default: typeof lanes[i] === 'number' ? lanes[i] : 0, span: this.span }))
  }

  get outputs(): readonly MapOutputSpec[] {
    return [new RegisteredPort(this.valueType, 'value', this.parts.length ? this.label : 'Value')]
  }

  /** What its control holds (undefined while it holds its default), or its parts built into one value, as the type's control stores it. */
  heldValue(params: Record<string, unknown>): unknown {
    const type = graphTypeRegistry.get(this.valueType)
    if (!this.parts.length) return params[inlineKey('value')]
    const lanes = this.value.kind === 'number' ? this.value.lanes : []
    const parts = this.parts.map((part, i) => {
      const v = params[inlineKey(part)]
      return typeof v === 'number' && Number.isFinite(v) ? v : typeof lanes[i] === 'number' ? lanes[i] : 0
    })
    return type?.stored?.(numberValue(this.valueType, parts))
  }

  /** Bound to a graph property, it is named after it. */
  titleFor(params: Record<string, unknown>, graph?: GraphDoc): string | undefined {
    return propertyOf(graph, params)?.name
  }

  evaluate(io: GraphNodeIO): GraphNodeResult {
    const bound = io.param(PROPERTY_PARAM)
    if (typeof bound === 'string' && bound) {
      const value = io.property(bound)
      if (!value) io.issue('Its property is gone or has no value')
      return value ? { value } : {}
    }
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

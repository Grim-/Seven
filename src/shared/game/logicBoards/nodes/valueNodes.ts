import { LogicNodeDef, dataIn, dataOut, type LogicNodeIO } from '../../../extensions/logicBoards/nodes'
import type { BoardTone } from '../../../extensions/nodes/registry'
import { keepNodesMade } from './madeNodes'
import {
  boundProperty,
  graphTypeRegistry,
  inlineKey,
  PROPERTY_PARAM,
  propertyOf,
  type GraphDoc,
  type GraphNodeResult,
  type GraphTypeDef,
  type GraphValueNodeSpec,
  type MapInputSpec
} from '../../../graphTypes'

const VALUE_TONES: readonly BoardTone[] = ['default', 'accent', 'ok', 'alert', 'cyan']
const toneOf = (tone: string | undefined): BoardTone => VALUE_TONES.find((t) => t === tone) ?? 'cyan'

/**
 * A constant (or a pick from the type's own picker) of one registered graph type, listed under Inputs. Bound to a
 * property of its board it has no input: it is named after the property and gives its value.
 */
class ValueNode extends LogicNodeDef {
  readonly id: string
  readonly label: string
  readonly groupId = 'inputs'
  readonly subgroupId: string
  readonly icon: string
  readonly tone: BoardTone
  readonly description: string
  readonly order: number
  readonly valueType: string
  readonly outputs
  /** The input its own value is set on or wired into. */
  private readonly held: MapInputSpec

  constructor(type: GraphTypeDef, spec: GraphValueNodeSpec) {
    super()
    const label = spec.label ?? type.label
    this.id = spec.id
    this.label = label
    this.subgroupId = spec.subgroup
    this.icon = spec.icon
    this.tone = toneOf(type.tone)
    this.description = `A ${type.label} value.`
    this.order = 100 + (type.order ?? 0) / 100
    this.valueType = type.id
    this.held = dataIn('value', label, type.id, {
      ...(spec.default ? { default: spec.default } : {}),
      ...(spec.span ? { span: spec.span } : {})
    })
    this.outputs = [dataOut('value', label, type.id)]
  }

  inputsFor(params: Record<string, unknown>): readonly MapInputSpec[] {
    return boundProperty(params) ? [] : [this.held]
  }

  heldValue(params: Record<string, unknown>): unknown {
    return params[inlineKey('value')] ?? params.value
  }

  titleFor(params: Record<string, unknown>, graph?: GraphDoc): string | undefined {
    return propertyOf(graph, params)?.name
  }

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const bound = boundProperty({ [PROPERTY_PARAM]: io.param(PROPERTY_PARAM) })
    if (bound) {
      const value = io.property(bound)
      return value ? { value } : {}
    }
    const val = io.input('value')
    return val ? { value: val } : {}
  }
}

/** One Value node per graph type that asks for one (`valueNode`). */
keepNodesMade(
  () => graphTypeRegistry.list().flatMap((type) => {
    const spec = type.valueNode
    return spec ? [{ key: type.id, from: spec, make: () => new ValueNode(type, spec), owner: graphTypeRegistry.ownerOf(type.id) ?? undefined }] : []
  }),
  [(changed) => graphTypeRegistry.subscribe(changed)]
)

import { LogicNodeDef, dataIn, dataOut, registerLogicNode, type LogicNodeIO } from '../../../extensions/logicBoards/nodes'
import type { BoardTone } from '../../../extensions/nodes/registry'
import { graphTypeRegistry, type GraphNodeResult, type GraphTypeDef, type GraphValueNodeSpec } from '../../../graphTypes'

const VALUE_TONES: readonly BoardTone[] = ['default', 'accent', 'ok', 'alert', 'cyan']
const toneOf = (tone: string | undefined): BoardTone => VALUE_TONES.find((t) => t === tone) ?? 'cyan'

/** A constant (or a pick from the type's own picker) of one registered graph type, listed under Inputs. */
class ValueNode extends LogicNodeDef {
  readonly id: string
  readonly label: string
  readonly groupId = 'inputs'
  readonly subgroupId: string
  readonly icon: string
  readonly tone: BoardTone
  readonly description: string
  readonly order: number
  readonly inputs
  readonly outputs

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
    this.inputs = [
      dataIn('value', label, type.id, {
        ...(spec.default ? { default: spec.default } : {}),
        ...(spec.span ? { span: spec.span } : {})
      })
    ]
    this.outputs = [dataOut('value', label, type.id)]
  }

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    const val = io.input('value')
    return val ? { value: val } : {}
  }
}

/** One Value node per graph type that asks for one (`valueNode`), kept in step as types come and go (Modules). */
const valueNodes = new Map<string, { spec: GraphValueNodeSpec; dispose: () => void }>()

function syncValueNodes(): void {
  const wanted = new Map<string, GraphTypeDef>()
  for (const type of graphTypeRegistry.list()) if (type.valueNode) wanted.set(type.id, type)
  for (const [typeId, entry] of valueNodes) {
    if (wanted.get(typeId)?.valueNode === entry.spec) continue
    entry.dispose()
    valueNodes.delete(typeId)
  }
  for (const [typeId, type] of wanted) {
    if (valueNodes.has(typeId) || !type.valueNode) continue
    const owner = graphTypeRegistry.ownerOf(typeId) ?? 'builtin'
    valueNodes.set(typeId, { spec: type.valueNode, dispose: registerLogicNode(new ValueNode(type, type.valueNode), owner) })
  }
}

graphTypeRegistry.subscribe(syncValueNodes)
syncValueNodes()

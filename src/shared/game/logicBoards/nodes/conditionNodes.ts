import { dataIn, dataOut, execIn, execOut, logicNodeRegistry, type LogicNodeIO } from '../../../extensions/logicBoards/nodes'
import { numberValue, type GraphNodeResult, type MapInputSpec } from '../../../graphTypes'
import { conditionFields } from '../../core'
import { conditionLeafMetas, type ConditionKindMeta } from '../../rules/conditions'
import { CheckNodeDef } from './kinds/CheckNodeDef'
import { keepNodesMade } from './madeNodes'
import { ParamInputs } from './parts'
import { entityIdOf } from './read'

export const conditionNodeId = (kind: string): string => `condition:${kind}`

/** Asks what one condition asks (as a trigger, a link or a trait does), with a path for each answer. */
class ConditionNode extends CheckNodeDef {
  readonly id: string
  readonly label: string
  readonly groupId = 'info'
  readonly subgroupId: string
  readonly icon: string
  readonly tone = 'accent' as const
  readonly order = 330
  readonly description: string
  readonly inputs: readonly MapInputSpec[]
  readonly outputs = [execOut('yes', 'Yes'), execOut('no', 'No'), dataOut('has', 'Answer', 'bool')]
  private readonly ofSomeone: boolean

  constructor(private readonly meta: ConditionKindMeta) {
    super()
    this.id = conditionNodeId(meta.kind)
    this.label = meta.label
    this.icon = meta.icon ?? 'CircleQuestionMark'
    this.description = meta.description
    this.ofSomeone = !meta.asks
    this.subgroupId = this.ofSomeone ? 'characters' : 'world'
    this.inputs = [execIn(), ...(this.ofSomeone ? [dataIn('target', 'Target', 'entity', { wireOnly: true, hint: 'A character, or anything placed on a map' })] : [])]
  }

  private get fields(): ParamInputs {
    return new ParamInputs(conditionFields(this.meta.kind))
  }

  inputsFor(): readonly MapInputSpec[] {
    return this.fields.inputs()
  }

  private passes(io: LogicNodeIO): boolean {
    const target = entityIdOf(io.input('target'))
    if (this.ofSomeone && !target) {
      io.issue(`${this.label} needs something wired to Target`)
      return false
    }
    const set = this.fields.read(io)
    if (!Object.values(set).some((v) => v !== '' && typeof v !== 'boolean')) {
      io.issue(`${this.label} has nothing set to check`)
      return false
    }
    const asked = io.env.services.testCondition({ type: this.meta.kind, ...set }, target)
    if (!asked.ok) io.issue(asked.summary)
    return asked.passed
  }

  evaluateData(io: LogicNodeIO): GraphNodeResult {
    return { has: numberValue('bool', [this.passes(io) ? 1 : 0]) }
  }
}

/** Why a condition has no node of its own on Logic Boards; null when it has one. */
export function conditionNodeRefusal(meta: ConditionKindMeta): string | null {
  if (meta.asks === 'signal') return 'a board is not given the signal'
  const made = logicNodeRegistry.list().find((def) => def.conditions?.includes(meta.kind))
  return made ? `${made.label} asks it` : null
}

/** One check per condition that has none by hand. */
keepNodesMade(
  () => conditionLeafMetas().filter((meta) => !conditionNodeRefusal(meta)).map((meta) => ({ key: meta.kind, from: meta, make: () => new ConditionNode(meta) })),
  [(changed) => logicNodeRegistry.subscribe(changed)]
)

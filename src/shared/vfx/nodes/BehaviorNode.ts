import { BehaviorOutPort } from '../ports'
import type { VfxNodeIO } from '../../extensions/vfx/nodes'
import type { GraphNodeResult, MapOutputSpec } from '../../graphTypes'
import type { ParticleBehavior } from '../behaviors/registry'
import { fieldsOfParams, type ChoiceField, type ConfigField } from '../graph/fields'
import { VfxConfigNode } from './configNode'

/** The node id of a particle behaviour. */
export const behaviorNodeId = (kind: string) => `behavior:${kind}`

/**
 * A particle behaviour as a node: its settings are its inputs, and it gives the behaviour to wire into
 * an emitter's Behaviours. One is made for every registered behaviour.
 */
export class BehaviorNode extends VfxConfigNode {
  readonly id: string
  readonly label: string
  readonly group = 'Forces & Movement'
  readonly subgroup?: string
  readonly icon?: string
  readonly description?: string
  readonly tone = 'cyan' as const
  readonly outputs: readonly MapOutputSpec[] = [new BehaviorOutPort('behavior', 'Behaviour')]
  readonly fields: readonly ConfigField[]
  private readonly own: readonly ChoiceField[]

  constructor(private readonly behavior: ParticleBehavior) {
    super()
    this.id = behaviorNodeId(behavior.kind)
    this.label = behavior.label
    if (behavior.group) this.subgroup = behavior.group
    if (behavior.icon) this.icon = behavior.icon
    if (behavior.description) this.description = behavior.description
    const { fields, choices } = fieldsOfParams(behavior.params ?? [])
    this.fields = fields
    this.own = choices
  }

  get choices(): readonly ChoiceField[] {
    return this.own
  }

  evaluate(io: VfxNodeIO): GraphNodeResult {
    return { behavior: { kind: 'behavior', behavior: { kind: this.behavior.kind, params: this.configOf(io) } } }
  }
}

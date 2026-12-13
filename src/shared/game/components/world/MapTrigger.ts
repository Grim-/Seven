import { registerComponent, test, type ConditionContext, type ConditionDef, type Verb } from '../../core'
import { PART_TRIGGERS } from '../../partGroups'
import type { TriggerDef } from '../../triggers'
import { EmitEvent } from './EmitEvent'

export class MapTrigger extends EmitEvent {
  static readonly type: string = 'world.mapTrigger'
  static readonly LABEL: string = 'Map Trigger'
  static readonly ICON: string = 'Zap'
  static readonly GROUP = PART_TRIGGERS
  static readonly DESCRIPTION = 'Signals an arrival or interaction after its conditions pass.'
  static readonly PARAMS = {
    ...EmitEvent.PARAMS,
    event: { kind: 'choice' as const, choices: ['OnEnter', 'OnInteract'], default: 'OnInteract', description: 'When to fire.' },
    when: { kind: 'conditions' as const, default: [], description: 'Requirements on the visitor.' }
  }

  static readonly interaction: Verb = { id: 'trigger.activate', label: 'Activate {name}', rank: 0 }

  affordances(): Verb[] {
    return [MapTrigger.interaction]
  }

  blockedBy(context: ConditionContext): ConditionDef | undefined {
    return (this.params.when as ConditionDef[]).find(rule => !test(rule, context))
  }

  static definition(trigger: TriggerDef) {
    const when: ConditionDef[] = []
    if (trigger.needsItem) when.push({ type: 'hasItem', id: trigger.needsItem })
    if (trigger.needsFlag) when.push({ type: 'storyFlag', key: trigger.needsFlag })
    if (trigger.hiddenIfFlag) when.push({ type: 'not', of: { type: 'storyFlag', key: trigger.hiddenIfFlag } })
    return { type: MapTrigger.type, event: trigger.fires === 'enter' ? 'OnEnter' : 'OnInteract', when }
  }
}

registerComponent(MapTrigger)

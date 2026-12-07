import { REUSE, type EffectGroup } from '../../effectGroups'
import { registerComponent, type Component, type GameEntity, type TooltipRow } from '../../core'
import { Action, ActionPiece, type ActionEvent } from '../Action'
import { USE_TRIGGER_ACTION } from './storedPiece'

export class UseTriggerAction extends ActionPiece {
  static readonly type: string = USE_TRIGGER_ACTION
  static readonly DESCRIPTION: string = 'Runs a Storyboard, so one reusable graph of effects and world logic can be shared across abilities, items, and triggers.'
  static readonly PARAMS = {
    ...ActionPiece.PARAMS_BASE,
    action: { kind: 'storedAction' as const, default: '', description: 'Which Storyboard to run.' }
  }
  static readonly SENTENCE: string = 'Run storyboard {action} on the {who}'
  static readonly GROUP: EffectGroup | null = REUSE
  static readonly ICON: string = 'Link'

  canApply(host: Component | GameEntity): true | string {
    return host instanceof Action ? true : 'this piece belongs inside an ability, item, reaction, or buff'
  }

  tooltipRows(): TooltipRow[] {
    return [{ label: 'Storyboard', value: String(this.params.action) || 'none' }]
  }

  handle(event: ActionEvent): void {
    const id = String(this.params.action)
    if (id && event.runStored?.(id, event)) this.next(event)
  }
}

registerComponent(UseTriggerAction)

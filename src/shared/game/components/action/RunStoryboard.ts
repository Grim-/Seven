import { REUSE, type EffectGroup } from '../../effectGroups'
import { registerComponent, type Component, type GameEntity, type TooltipRow } from '../../core'
import { Action, ActionPiece, type ActionEvent } from '../Action'
import { RUN_STORYBOARD } from './storedPiece'

export class RunStoryboard extends ActionPiece {
  static readonly type: string = RUN_STORYBOARD
  static readonly LABEL: string = 'Run Storyboard'
  static readonly DESCRIPTION: string = 'Runs a Storyboard, so one reusable graph of effects and world logic can be shared by abilities, items, reactions and buffs.'
  static readonly PARAMS = {
    ...ActionPiece.PARAMS_BASE,
    action: { kind: 'storedAction' as const, default: '', description: 'Which Storyboard to run.' }
  }
  static readonly SENTENCE: string = 'Run storyboard {action} on the {who}'
  static readonly GROUP: EffectGroup | null = REUSE
  static readonly ICON: string = 'Link'
  static readonly ONE_AT_A_TIME: boolean = true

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

registerComponent(RunStoryboard)

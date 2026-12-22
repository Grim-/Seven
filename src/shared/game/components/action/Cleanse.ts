import { HELP, type EffectGroup } from '../../effectGroups'
import { createComponent, registerComponent } from '../../core'
import { ActionPiece, type ActionEvent } from '../Action'
import { isReversible } from '../../interfaces/Reversible'
import type { Reversal } from '../../interfaces/Reversal'

/** Takes back states that the target's own traits set on it (burnt, frozen), each through the trait's own undo. */
export class Cleanse extends ActionPiece {
  static readonly type: string = 'action.cleanse'
  static readonly DESCRIPTION: string = 'Takes back states the target\'s own traits set on it, such as burnt or frozen, each the way that trait undoes it.'
  static readonly PARAMS = {
    ...ActionPiece.PARAMS_BASE,
    state: { kind: 'text' as const, default: '', description: 'Only this state, such as burnt. Empty takes back every one.' }
  }
  static readonly SENTENCE: string = 'Cleanse[ {state}] from the {who}'
  static readonly GROUP: EffectGroup | null = HELP
  static readonly ICON: string = 'Droplets'

  handle(event: ActionEvent): void {
    const name = event.target?.named ?? 'No one'
    const state = String(this.params.state || '').trim().toLowerCase()
    const wanted = (r: Reversal): boolean => !state || r.label.toLowerCase() === state
    const found = (event.target?.all(isReversible) ?? []).flatMap((holder) => holder.reversals()).filter(wanted)
    if (!found.length) return this.report(event, { cleansed: 0 }, `${name} has ${state || 'nothing'} to cleanse.`)
    for (const reversal of found) {
      for (const def of reversal.undo) {
        const piece = createComponent(def)
        if (piece instanceof ActionPiece) piece.handle(event)
      }
    }
    this.report(event, { cleansed: found.length }, `Cleansed ${found.map((r) => r.label).join(', ')} from ${name}.`)
    this.next(event)
  }
}

registerComponent(Cleanse)

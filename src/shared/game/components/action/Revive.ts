import { HELP, type EffectGroup } from '../../effectGroups'
import { registerComponent } from '../../core'
import { ActionPiece, type ActionEvent } from '../Action'
import { isRestorable } from '../../interfaces/Restorable'

/** Lifts a fallen state (dead, broken) on anything Restorable. */
export class Revive extends ActionPiece {
  static readonly type: string = 'action.revive'
  static readonly DESCRIPTION: string = 'Brings the target back from death at a share of its health. Works on anything that can fall and be brought back, if its body allows it.'
  static readonly PARAMS = {
    ...ActionPiece.PARAMS_BASE,
    fraction: { kind: 'number' as const, default: 0.5, min: 0.01, max: 1, description: 'Share of its health it comes back with (0.01–1).' }
  }
  static readonly SENTENCE: string = 'Revive the {who} at {fraction} health'
  static readonly GROUP: EffectGroup | null = HELP
  static readonly ICON: string = 'HeartPulse'
  /** How the result reads: `{name}` is the target. */
  static readonly DONE: string = '{name} returns from the brink.'
  static readonly NOT_NEEDED: string = '{name} does not need reviving.'
  static readonly NOT_ALLOWED: string = '{name} cannot be brought back.'

  handle(event: ActionEvent): void {
    const words = this.constructor as typeof Revive
    const say = (line: string): string => line.replace('{name}', event.target?.named ?? 'No one')
    const fallen = event.target?.comps.find(isRestorable)
    if (!fallen || !fallen.isFallen()) return this.report(event, { restored: false }, say(words.NOT_NEEDED))
    if (!fallen.canRestore()) return this.report(event, { restored: false }, say(words.NOT_ALLOWED))
    const fraction = Math.max(0.01, Math.min(1, Number(this.params.fraction ?? 0.5)))
    fallen.restore(fraction, event.action.id)
    this.report(event, { restored: true }, say(words.DONE))
    this.next(event)
  }
}

registerComponent(Revive)

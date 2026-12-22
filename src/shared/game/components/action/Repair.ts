import { registerComponent } from '../../core'
import { Revive } from './Revive'

/** Revive's wording for things: lifts the broken state of anything Restorable. */
export class Repair extends Revive {
  static readonly type: string = 'action.repair'
  static readonly DESCRIPTION: string = 'Mends something broken back into working order at a share of its health, clearing its broken state. Works on anything that can break and be fixed.'
  static readonly SENTENCE: string = 'Repair the {who} to {fraction} health'
  static readonly ICON: string = 'Wrench'
  static readonly DONE: string = '{name} is repaired.'
  static readonly NOT_NEEDED: string = '{name} is not broken.'
  static readonly NOT_ALLOWED: string = '{name} is beyond repair.'
}

registerComponent(Repair)

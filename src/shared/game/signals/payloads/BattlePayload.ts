import { SignalPayload, type PayloadField } from '../../core'

/** A fight began or ended. */
export class BattlePayload extends SignalPayload {
  static readonly LABEL: string = 'Battle'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    battle: { kind: 'text', label: 'Battle', description: 'Which fight.', default: '' },
    status: { kind: 'text', label: 'Outcome', description: 'How it ended: victory, defeat or fled.', default: '' }
  }

  declare battle: string
  declare status: string
}

import { SignalPayload, type PayloadField } from '../../core'

/** Experience earned. */
export class XpPayload extends SignalPayload {
  static readonly LABEL: string = 'Experience'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    amount: { kind: 'number', label: 'Amount', description: 'XP earned.', default: 0 },
    xp: { kind: 'number', label: 'XP', description: 'XP it has now.', default: 0 },
    level: { kind: 'number', label: 'Level', description: 'Its level now.', default: 0 },
    reason: { kind: 'text', label: 'Reason', description: 'What it was earned for.', default: '' }
  }

  declare amount: number
  declare xp: number
  declare level: number
  declare reason: string
}

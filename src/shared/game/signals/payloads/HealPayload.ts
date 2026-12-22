import { SignalPayload, type PayloadField } from '../../core'

/** Health given back. */
export class HealPayload extends SignalPayload {
  static readonly LABEL: string = 'Healing'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    amount: { kind: 'number', label: 'Amount', description: 'Health restored.', default: 0 },
    cause: { kind: 'text', label: 'Cause', description: 'What healed it.', default: '' }
  }

  declare amount: number
  declare cause: string
}

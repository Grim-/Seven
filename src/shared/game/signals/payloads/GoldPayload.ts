import { SignalPayload, type PayloadField } from '../../core'

/** Its gold changed. */
export class GoldPayload extends SignalPayload {
  static readonly LABEL: string = 'Gold'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    gold: { kind: 'number', label: 'Gold', description: 'Gold it has now.', default: 0 },
    change: { kind: 'number', label: 'Change', description: 'How much it went up (or down, below zero).', default: 0 }
  }

  declare gold: number
  declare change: number
}

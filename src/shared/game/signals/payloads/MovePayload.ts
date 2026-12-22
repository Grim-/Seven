import { SignalPayload, type PayloadField } from '../../core'

/** It moved. */
export class MovePayload extends SignalPayload {
  static readonly LABEL: string = 'Movement'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    distance: { kind: 'number', label: 'Distance', description: 'Feet moved.', default: 0 }
  }

  declare distance: number
}

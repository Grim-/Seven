import { SignalPayload, type PayloadField } from '../../core'

/** It used an ability or an item. */
export class UsePayload extends SignalPayload {
  static readonly LABEL: string = 'Use'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    action: { kind: 'text', label: 'Used', description: 'The ability or item it used.', default: '' },
    target: { kind: 'entity', label: 'Target', description: 'Who it was aimed at, if anyone.', default: null }
  }

  declare action: string
  declare target: string | null
}

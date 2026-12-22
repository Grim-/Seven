import { SignalPayload, type PayloadField } from '../../core'

/** It fell: died or broke. */
export class DeathPayload extends SignalPayload {
  static readonly LABEL: string = 'Death'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    cause: { kind: 'text', label: 'Cause', description: 'What brought it down.', default: null },
    source: { kind: 'entity', label: 'Source', description: 'Who brought it down, if anyone.', default: null }
  }

  declare cause: string | null
  declare source: string | null
}

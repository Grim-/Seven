import { SignalPayload, type PayloadField } from '../../core'

/** It was brought back. */
export class RevivePayload extends SignalPayload {
  static readonly LABEL: string = 'Revival'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    fraction: { kind: 'number', label: 'Share', description: 'Share of its health it came back with.', default: 0 },
    cause: { kind: 'text', label: 'Cause', description: 'What brought it back.', default: null }
  }

  declare fraction: number
  declare cause: string | null
}

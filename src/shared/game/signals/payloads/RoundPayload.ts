import { SignalPayload, type PayloadField } from '../../core'

/** A turn began or ended. */
export class RoundPayload extends SignalPayload {
  static readonly LABEL: string = 'Round'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    round: { kind: 'number', label: 'Round', description: 'Which round.', default: 0 }
  }

  declare round: number
}

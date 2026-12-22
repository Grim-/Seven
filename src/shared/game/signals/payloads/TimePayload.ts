import { SignalPayload, type PayloadField } from '../../core'

/** Game time passed. */
export class TimePayload extends SignalPayload {
  static readonly LABEL: string = 'Time'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    seconds: { kind: 'number', label: 'Seconds', description: 'Game seconds that passed.', default: 0 },
    source: { kind: 'text', label: 'Spent on', description: 'What spent the time: walking, travel, rest, waiting.', default: '' }
  }

  declare seconds: number
  declare source: string
}

import { SignalPayload, type PayloadField } from '../../core'
import type { DestinationRecord } from '../../crossing/Destination'

/** Some people going from one place to another. */
export class CrossingPayload extends SignalPayload {
  static readonly LABEL: string = 'Passing through'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    who: { kind: 'list', label: 'Who', description: 'Everyone going, by id.', default: null },
    from: { kind: 'text', label: 'From', description: 'The map they leave.', default: null },
    to: { kind: 'record', label: 'To', description: 'Where they are going.', default: null },
    by: { kind: 'text', label: 'By', description: 'What sends them: a door, a board, an agent.', default: '' },
    seconds: { kind: 'number', label: 'Seconds', description: 'How long the way takes.', default: 0 }
  }

  declare who: string[]
  declare from: string | null
  declare to: DestinationRecord
  declare by: string
  declare seconds: number
}

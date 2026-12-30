import { SignalPayload, type PayloadField } from '../../core'

/** Someone leaving a world they were playing in. */
export class LeaveWorldPayload extends SignalPayload {
  static readonly LABEL: string = 'Leaving a world'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    who: { kind: 'entity', label: 'Who', description: 'Who is leaving.', default: '' },
    world: { kind: 'text', label: 'World', description: 'The world they leave.', default: '' },
    save: { kind: 'text', label: 'Save', description: 'The save of that world they leave.', default: '' }
  }

  declare who: string
  declare world: string
  declare save: string
}

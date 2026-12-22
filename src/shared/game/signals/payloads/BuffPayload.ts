import { SignalPayload, type PayloadField } from '../../core'
import { BUFF_TEMPLATES } from '../../templateKinds'

/** A buff gained or lost. */
export class BuffPayload extends SignalPayload {
  static readonly LABEL: string = 'Buff'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    buff: { kind: 'template', templateKind: BUFF_TEMPLATES, label: 'Buff', description: 'Which buff.', default: '' },
    source: { kind: 'entity', label: 'Source', description: 'Who put it on, if anyone.', default: null }
  }

  declare buff: string
  declare source: string | null
}

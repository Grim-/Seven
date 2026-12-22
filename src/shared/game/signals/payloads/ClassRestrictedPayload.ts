import { SignalPayload, type PayloadField } from '../../core'
import { CLASS_TEMPLATES } from '../../templateKinds'

/** A class became restricted, or free again. */
export class ClassRestrictedPayload extends SignalPayload {
  static readonly LABEL: string = 'Class restriction'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    classId: { kind: 'template', templateKind: CLASS_TEMPLATES, label: 'Class', description: 'Which class.', default: '' },
    label: { kind: 'text', label: 'Class name', description: 'Its name.', default: '' },
    restricted: { kind: 'flag', label: 'Restricted', description: 'Whether it is restricted now.', default: false },
    reasons: { kind: 'list', label: 'Reasons', description: 'Why it is restricted.', default: [] }
  }

  declare classId: string
  declare label: string
  declare restricted: boolean
  declare reasons: string[]
}

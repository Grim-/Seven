import { SignalPayload, type PayloadField } from '../../core'
import { CLASS_TEMPLATES } from '../../templateKinds'

/** A class gained or lost. */
export class ClassPayload extends SignalPayload {
  static readonly LABEL: string = 'Class'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    classId: { kind: 'template', templateKind: CLASS_TEMPLATES, label: 'Class', description: 'Which class.', default: '' },
    label: { kind: 'text', label: 'Class name', description: 'Its name.', default: '' },
    level: { kind: 'number', label: 'Level', description: 'Its level in that class.', default: 0 },
    cost: { kind: 'text', label: 'Cost', description: 'How it was granted: free, or spending unspent levels.', default: '' },
    reason: { kind: 'text', label: 'Reason', description: 'Why.', default: '' }
  }

  declare classId: string
  declare label: string
  declare level: number
  declare cost: string
  declare reason: string
}

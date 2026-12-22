import { SignalPayload, type PayloadField } from '../../core'

/** It took on a form, or dropped one. */
export class FormPayload extends SignalPayload {
  static readonly LABEL: string = 'Form'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    form: { kind: 'text', label: 'Form', description: 'Which form.', default: '' },
    manifest: { kind: 'text', label: 'Is now', description: 'What its body is now.', default: '' }
  }

  declare form: string
  declare manifest: string
}

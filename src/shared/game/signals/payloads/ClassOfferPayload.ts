import { SignalPayload, type PayloadField } from '../../core'
import { CLASS_TEMPLATES } from '../../templateKinds'

/** A class can be unlocked now, if the player accepts. */
export class ClassOfferPayload extends SignalPayload {
  static readonly LABEL: string = 'Class offer'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    classId: { kind: 'template', templateKind: CLASS_TEMPLATES, label: 'Class', description: 'Which class.', default: '' },
    label: { kind: 'text', label: 'Class name', description: 'Its name.', default: '' },
    signal: { kind: 'text', label: 'Because of', description: 'The signal that set it off.', default: '' },
    prompt: { kind: 'text', label: 'Prompt', description: 'The question put to the player.', default: '' },
    triggeredAt: { kind: 'number', label: 'When', description: 'When it was offered.', default: 0 }
  }

  declare classId: string
  declare label: string
  declare signal: string
  declare prompt: string
  declare triggeredAt: number
}

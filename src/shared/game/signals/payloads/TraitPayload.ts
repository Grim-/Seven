import { SignalPayload, type PayloadField } from '../../core'
import { CLASS_TEMPLATES, TRAIT_TEMPLATES } from '../../templateKinds'

/** A trait gained or lost. */
export class TraitPayload extends SignalPayload {
  static readonly LABEL: string = 'Trait'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    trait: { kind: 'template', templateKind: TRAIT_TEMPLATES, label: 'Trait', description: 'Which trait.', default: '' },
    label: { kind: 'text', label: 'Trait name', description: 'Its name.', default: '' },
    sourceClass: { kind: 'template', templateKind: CLASS_TEMPLATES, label: 'From class', description: 'The class that gave it, if any.', default: '' },
    reason: { kind: 'text', label: 'Reason', description: 'Why it was lost.', default: '' }
  }

  declare trait: string
  declare label: string
  declare sourceClass: string
  declare reason: string
}

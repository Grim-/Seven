import { SignalPayload, type PayloadField } from '../../core'
import { DAMAGE_TYPES } from '../../templateKinds'

/** Damage taken: how much, of what type, from what, and by whom. */
export class DamagePayload extends SignalPayload {
  static readonly LABEL: string = 'Damage'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    amount: { kind: 'number', label: 'Amount', description: 'Health it took.', default: 0 },
    type: { kind: 'template', templateKind: DAMAGE_TYPES, label: 'Damage type', description: 'What kind of damage it was.', default: '' },
    cause: { kind: 'text', label: 'Cause', description: 'The ability, buff or item that caused it.', default: '' },
    source: { kind: 'entity', label: 'Source', description: 'Who dealt it, if anyone.', default: null }
  }

  declare amount: number
  declare type: string
  declare cause: string
  declare source: string | null
}

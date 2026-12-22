import type { PayloadField } from '../../core'
import { DamagePayload } from './DamagePayload'

/** Damage this one dealt to a target. */
export class DamageDealtPayload extends DamagePayload {
  static readonly LABEL: string = 'Damage dealt'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...DamagePayload.FIELDS,
    target: { kind: 'entity', label: 'Target', description: 'Who took it.', default: null }
  }

  declare target: string | null
}

import type { PayloadField } from '../../core'
import { DeathPayload } from './DeathPayload'

/** It is about to fall; healing it now saves it. */
export class BeforeDeathPayload extends DeathPayload {
  static readonly LABEL: string = 'About to fall'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...DeathPayload.FIELDS,
    overflow: { kind: 'number', label: 'Overflow', description: 'Damage beyond what it had left.', default: 0 }
  }

  declare overflow: number
}

import type { PayloadField } from '../../core'
import { BuffPayload } from './BuffPayload'

/** A buff it already had gained stacks. */
export class BuffStackPayload extends BuffPayload {
  static readonly LABEL: string = 'Buff stacks'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...BuffPayload.FIELDS,
    stacks: { kind: 'number', label: 'Stacks', description: 'Stacks it has now.', default: 0 }
  }

  declare stacks: number
}

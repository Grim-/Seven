import { SignalPayload, type PayloadField } from '../../core'

/** A bonded being took over its host. */
export class BondPayload extends SignalPayload {
  static readonly LABEL: string = 'Bond'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    bond: { kind: 'text', label: 'Bond', description: 'Which bond.', default: '' },
    inner: { kind: 'text', label: 'Inner', description: 'Who took over.', default: '' }
  }

  declare bond: string
  declare inner: string
}

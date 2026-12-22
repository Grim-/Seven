import { SignalPayload, type PayloadField } from '../../core'
import { ITEM_TEMPLATES } from '../../templateKinds'

/** An item put on or taken off a slot. */
export class EquipPayload extends SignalPayload {
  static readonly LABEL: string = 'Equipment'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    item: { kind: 'template', templateKind: ITEM_TEMPLATES, label: 'Item', description: 'Which item.', default: '' },
    slot: { kind: 'text', label: 'Slot', description: 'Which slot.', default: '' }
  }

  declare item: string
  declare slot: string
}

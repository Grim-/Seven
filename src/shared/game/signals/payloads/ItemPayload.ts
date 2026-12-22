import { SignalPayload, type PayloadField } from '../../core'
import { ITEM_TEMPLATES } from '../../templateKinds'

/** Items gained, lost or used. */
export class ItemPayload extends SignalPayload {
  static readonly LABEL: string = 'Item'
  static readonly FIELDS: Record<string, PayloadField> = {
    ...SignalPayload.FIELDS,
    item: { kind: 'template', templateKind: ITEM_TEMPLATES, label: 'Item', description: 'Which item.', default: '' },
    count: { kind: 'number', label: 'Count', description: 'How many.', default: 1 }
  }

  declare item: string
  declare count: number
}

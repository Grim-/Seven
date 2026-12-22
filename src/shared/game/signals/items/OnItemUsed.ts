import { registerSignal } from '../../core'
import { ItemPayload } from '../payloads/ItemPayload'

export const OnItemUsed = registerSignal({ id: 'OnItemUsed', label: 'On Item Used', group: 'Buffs & Items', description: 'It uses an item.', payload: ItemPayload })

import { registerSignal } from '../../core'
import { ItemPayload } from '../payloads/ItemPayload'

export const OnItemLost = registerSignal({ id: 'OnItemLost', label: 'On Item Lost', group: 'Buffs & Items', description: 'It loses or spends items.', payload: ItemPayload })

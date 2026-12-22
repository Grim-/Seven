import { registerSignal } from '../../core'
import { ItemPayload } from '../payloads/ItemPayload'

export const OnItemGained = registerSignal({ id: 'OnItemGained', label: 'On Item Gained', group: 'Buffs & Items', description: 'Items go into its inventory.', payload: ItemPayload })

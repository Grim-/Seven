import { registerSignal } from '../../core'
import { EquipPayload } from '../payloads/EquipPayload'

export const OnEquipped = registerSignal({ id: 'OnEquipped', label: 'On Equipped', group: 'Buffs & Items', description: 'It puts an item on a slot.', payload: EquipPayload })

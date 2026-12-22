import { registerSignal } from '../../core'
import { EquipPayload } from '../payloads/EquipPayload'

export const OnUnequipped = registerSignal({ id: 'OnUnequipped', label: 'On Unequipped', group: 'Buffs & Items', description: 'It takes an item off a slot.', payload: EquipPayload })

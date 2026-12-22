import { registerSignal } from '../../core'
import { UsePayload } from '../payloads/UsePayload'

export const OnUse = registerSignal({ id: 'OnUse', label: 'On Use', group: 'Movement & Actions', description: 'It uses an ability or an item.', payload: UsePayload })

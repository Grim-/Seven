import { registerSignal } from '../../core'
import { UsePayload } from '../payloads/UsePayload'

export const OnCast = registerSignal({ id: 'OnCast', label: 'On Cast', group: 'Movement & Actions', description: 'It uses an ability.', payload: UsePayload })

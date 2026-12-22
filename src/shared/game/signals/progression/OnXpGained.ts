import { registerSignal } from '../../core'
import { XpPayload } from '../payloads/XpPayload'

export const OnXpGained = registerSignal({ id: 'OnXpGained', label: 'On XP Gained', group: 'Progression & Story', description: 'It earns XP.', payload: XpPayload })

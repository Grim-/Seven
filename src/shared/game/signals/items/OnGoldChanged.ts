import { registerSignal } from '../../core'
import { GoldPayload } from '../payloads/GoldPayload'

export const OnGoldChanged = registerSignal({ id: 'OnGoldChanged', label: 'On Gold Changed', group: 'Buffs & Items', description: 'Its gold changes.', payload: GoldPayload })

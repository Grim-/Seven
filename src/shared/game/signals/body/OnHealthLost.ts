import { registerSignal } from '../../core'
import { DamagePayload } from '../payloads/DamagePayload'

export const OnHealthLost = registerSignal({ id: 'OnHealthLost', label: 'On Health Lost', group: 'Combat & Health', description: 'Its health goes down.', payload: DamagePayload })

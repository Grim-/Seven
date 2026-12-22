import { registerSignal } from '../../core'
import { HealPayload } from '../payloads/HealPayload'

export const OnHealed = registerSignal({ id: 'OnHealed', label: 'On Healed', group: 'Combat & Health', description: 'Its health is restored.', payload: HealPayload })

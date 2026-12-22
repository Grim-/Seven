import { registerSignal } from '../../core'
import { DamagePayload } from '../payloads/DamagePayload'

export const OnHurt = registerSignal({ id: 'OnHurt', label: 'On Hurt', group: 'Combat & Health', description: 'It takes damage.', payload: DamagePayload })

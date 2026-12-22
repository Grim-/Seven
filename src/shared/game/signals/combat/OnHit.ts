import { registerSignal } from '../../core'
import { DamageDealtPayload } from '../payloads/DamageDealtPayload'

export const OnHit = registerSignal({ id: 'OnHit', label: 'On Hit', group: 'Combat & Health', description: 'It lands a hit with an ability or weapon.', payload: DamageDealtPayload })

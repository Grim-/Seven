import { registerSignal } from '../../core'
import { DamageDealtPayload } from '../payloads/DamageDealtPayload'

export const OnDamageDealt = registerSignal({ id: 'OnDamageDealt', label: 'On Damage Dealt', group: 'Combat & Health', description: 'It deals damage to a target.', payload: DamageDealtPayload })

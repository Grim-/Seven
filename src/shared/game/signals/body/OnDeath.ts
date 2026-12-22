import { registerSignal } from '../../core'
import { DeathPayload } from '../payloads/DeathPayload'

export const OnDeath = registerSignal({ id: 'OnDeath', label: 'On Death', group: 'Combat & Health', description: 'It falls at zero health: dies or breaks.', payload: DeathPayload })

import { registerSignal } from '../../core'
import { RoundPayload } from '../payloads/RoundPayload'

export const OnTurnStart = registerSignal({ id: 'OnTurnStart', label: 'On Turn Start', group: 'Time & Rest', description: 'Its turn starts; outside a fight, each round of time that passes.', payload: RoundPayload })

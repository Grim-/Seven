import { registerSignal } from '../../core'
import { RoundPayload } from '../payloads/RoundPayload'

export const OnTurnEnd = registerSignal({ id: 'OnTurnEnd', label: 'On Turn End', group: 'Time & Rest', description: 'Its turn ends; outside a fight, each round of time that passes.', payload: RoundPayload })

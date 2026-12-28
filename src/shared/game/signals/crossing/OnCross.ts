import { registerSignal } from '../../core'
import { CrossingPayload } from '../payloads/CrossingPayload'

export const OnCross = registerSignal({ id: 'OnCross', label: 'On Passing Through', group: 'Movement & Actions', description: 'Someone has passed through, heard where they left.', payload: CrossingPayload })

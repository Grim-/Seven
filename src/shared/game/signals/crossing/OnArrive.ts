import { registerSignal } from '../../core'
import { CrossingPayload } from '../payloads/CrossingPayload'

export const OnArrive = registerSignal({ id: 'OnArrive', label: 'On Arriving', group: 'Movement & Actions', description: 'Someone has arrived, heard by them where they now are.', payload: CrossingPayload })

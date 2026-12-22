import { registerSignal } from '../../core'
import { RevivePayload } from '../payloads/RevivePayload'

export const OnRevived = registerSignal({ id: 'OnRevived', label: 'On Revived', group: 'Combat & Health', description: 'It is brought back from falling.', payload: RevivePayload })

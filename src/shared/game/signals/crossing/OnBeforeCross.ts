import { registerSignal } from '../../core'
import { BeforeCrossPayload } from '../payloads/BeforeCrossPayload'

export const OnBeforeCross = registerSignal({ id: 'OnBeforeCross', label: 'On Before Passing Through', group: 'Movement & Actions', description: 'Someone is about to pass through; it can still be stopped or changed.', payload: BeforeCrossPayload })

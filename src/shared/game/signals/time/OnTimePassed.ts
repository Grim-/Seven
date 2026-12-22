import { registerSignal } from '../../core'
import { TimePayload } from '../payloads/TimePayload'

export const OnTimePassed = registerSignal({ id: 'OnTimePassed', label: 'On Time Passed', group: 'Time & Rest', description: 'Game time passes.', payload: TimePayload })

import { registerSignal, SignalPayload } from '../../core'

export const OnLongRest = registerSignal({ id: 'OnLongRest', label: 'On Long Rest', group: 'Time & Rest', description: 'It finishes a long rest.', payload: SignalPayload })

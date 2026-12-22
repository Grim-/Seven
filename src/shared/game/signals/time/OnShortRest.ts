import { registerSignal, SignalPayload } from '../../core'

export const OnShortRest = registerSignal({ id: 'OnShortRest', label: 'On Short Rest', group: 'Time & Rest', description: 'It finishes a short rest.', payload: SignalPayload })

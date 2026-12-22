import { registerSignal } from '../registry'
import { SignalPayload } from '../SignalPayload'

export const OnDestroy = registerSignal({ id: 'OnDestroy', label: 'On Destroy', group: 'Lifecycle', description: 'It is destroyed or leaves play.', payload: SignalPayload })

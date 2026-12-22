import { registerSignal } from '../registry'
import { SignalPayload } from '../SignalPayload'

export const OnSpawn = registerSignal({ id: 'OnSpawn', label: 'On Spawn', group: 'Lifecycle', description: 'It spawns into play.', payload: SignalPayload })

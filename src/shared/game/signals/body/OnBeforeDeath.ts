import { registerSignal } from '../../core'
import { BeforeDeathPayload } from '../payloads/BeforeDeathPayload'

export const OnBeforeDeath = registerSignal({ id: 'OnBeforeDeath', label: 'On Before Death', group: 'Combat & Health', description: 'It is about to fall; healing it now saves it.', payload: BeforeDeathPayload })

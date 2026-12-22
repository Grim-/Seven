import { registerSignal } from '../../core'
import { BuffPayload } from '../payloads/BuffPayload'

export const OnBuffRemoved = registerSignal({ id: 'OnBuffRemoved', label: 'On Buff Removed', group: 'Buffs & Items', description: 'A buff wears off or is taken off.', payload: BuffPayload })

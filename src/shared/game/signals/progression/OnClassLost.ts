import { registerSignal } from '../../core'
import { ClassPayload } from '../payloads/ClassPayload'

export const OnClassLost = registerSignal({ id: 'OnClassLost', label: 'On Class Lost', group: 'Progression & Story', description: 'It loses a class for good.', payload: ClassPayload })

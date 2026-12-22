import { registerSignal } from '../../core'
import { ClassPayload } from '../payloads/ClassPayload'

export const OnClassGained = registerSignal({ id: 'OnClassGained', label: 'On Class Gained', group: 'Progression & Story', description: 'It gains a class.', payload: ClassPayload })

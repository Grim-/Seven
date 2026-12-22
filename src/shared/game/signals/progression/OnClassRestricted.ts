import { registerSignal } from '../../core'
import { ClassRestrictedPayload } from '../payloads/ClassRestrictedPayload'

export const OnClassRestricted = registerSignal({ id: 'OnClassRestricted', label: 'On Class Restricted', group: 'Progression & Story', description: 'One of its classes becomes restricted, or free again.', payload: ClassRestrictedPayload })

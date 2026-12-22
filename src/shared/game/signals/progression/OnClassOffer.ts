import { registerSignal } from '../../core'
import { ClassOfferPayload } from '../payloads/ClassOfferPayload'

export const OnClassOffer = registerSignal({ id: 'OnClassOffer', label: 'On Class Offer', group: 'Progression & Story', description: 'A class can be unlocked now, if the player accepts.', payload: ClassOfferPayload })

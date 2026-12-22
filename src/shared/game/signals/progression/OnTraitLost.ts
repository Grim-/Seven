import { registerSignal } from '../../core'
import { TraitPayload } from '../payloads/TraitPayload'

export const OnTraitLost = registerSignal({ id: 'OnTraitLost', label: 'On Trait Lost', group: 'Progression & Story', description: 'It loses a trait.', payload: TraitPayload })

import { registerSignal } from '../../core'
import { TraitPayload } from '../payloads/TraitPayload'

export const OnTraitGained = registerSignal({ id: 'OnTraitGained', label: 'On Trait Gained', group: 'Progression & Story', description: 'It gains a trait.', payload: TraitPayload })

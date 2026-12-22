import { registerSignal } from '../../core'
import { FormPayload } from '../payloads/FormPayload'

export const OnFormRevert = registerSignal({ id: 'OnFormRevert', label: 'On Form Revert', group: 'Movement & Actions', description: 'It drops a form.', payload: FormPayload })

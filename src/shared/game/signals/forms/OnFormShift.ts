import { registerSignal } from '../../core'
import { FormPayload } from '../payloads/FormPayload'

export const OnFormShift = registerSignal({ id: 'OnFormShift', label: 'On Form Shift', group: 'Movement & Actions', description: 'It takes on a form.', payload: FormPayload })

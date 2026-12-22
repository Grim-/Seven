import { registerSignal } from '../../core'
import { MovePayload } from '../payloads/MovePayload'

export const OnMove = registerSignal({ id: 'OnMove', label: 'On Move', group: 'Movement & Actions', description: 'It moves.', payload: MovePayload })

import { registerSignal } from '../../core'
import { LeaveWorldPayload } from '../payloads/LeaveWorldPayload'

export const OnLeaveWorld = registerSignal({ id: 'OnLeaveWorld', label: 'On Leaving a World', group: 'Movement & Actions', description: 'Someone is leaving this world for another save, or for none; heard by them while they are still in it.', payload: LeaveWorldPayload })

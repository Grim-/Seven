import { registerSignal } from '../../core'
import { BuffPayload } from '../payloads/BuffPayload'

export const OnBuffApplied = registerSignal({ id: 'OnBuffApplied', label: 'On Buff Applied', group: 'Buffs & Items', description: 'It gains a buff.', payload: BuffPayload })

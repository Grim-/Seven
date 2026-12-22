import { registerSignal } from '../../core'
import { BuffStackPayload } from '../payloads/BuffStackPayload'

export const OnBuffStacked = registerSignal({ id: 'OnBuffStacked', label: 'On Buff Stacked', group: 'Buffs & Items', description: 'A buff it has gains stacks.', payload: BuffStackPayload })

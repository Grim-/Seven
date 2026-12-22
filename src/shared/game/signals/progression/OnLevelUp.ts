import { registerSignal } from '../../core'
import { LevelPayload } from '../payloads/LevelPayload'

export const OnLevelUp = registerSignal({ id: 'OnLevelUp', label: 'On Level Up', group: 'Progression & Story', description: 'It, or one of its classes, gains levels.', payload: LevelPayload })

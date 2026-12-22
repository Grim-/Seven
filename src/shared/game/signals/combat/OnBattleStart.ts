import { registerSignal } from '../../core'
import { BattlePayload } from '../payloads/BattlePayload'

export const OnBattleStart = registerSignal({ id: 'OnBattleStart', label: 'On Battle Start', group: 'Combat & Health', description: 'A turn-based fight begins.', payload: BattlePayload })

import { registerSignal } from '../../core'
import { BattlePayload } from '../payloads/BattlePayload'

export const OnBattleEnd = registerSignal({ id: 'OnBattleEnd', label: 'On Battle End', group: 'Combat & Health', description: 'A turn-based fight ends.', payload: BattlePayload })

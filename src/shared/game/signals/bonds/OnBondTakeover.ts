import { registerSignal } from '../../core'
import { BondPayload } from '../payloads/BondPayload'

export const OnBondTakeover = registerSignal({ id: 'OnBondTakeover', label: 'On Bond Takeover', group: 'Combat & Health', description: 'A being bonded to it takes over as it falls.', payload: BondPayload })

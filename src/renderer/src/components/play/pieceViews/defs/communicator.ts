import { Radio } from 'lucide-react'
import type { CommunicatorView } from '@shared/game/views'
import { registerPieceView } from '../registry'

registerPieceView<CommunicatorView>(
  {
    id: 'communicator',
    icon: Radio,
    screenId: 'sending_stone',
    defaultSize: { w: 420, h: 560 }
  },
  'builtin'
)

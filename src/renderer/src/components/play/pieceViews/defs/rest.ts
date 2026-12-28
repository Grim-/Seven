import { Flame } from 'lucide-react'
import type { RestPieceView } from '@shared/game/views'
import { usePlayMode } from '../../state/playModeStore'
import { registerPieceView } from '../registry'

registerPieceView<RestPieceView>(
  {
    id: 'rest',
    icon: Flame,
    open: ({ view, where, hostName }) => {
      const rest = view.provider
      usePlayMode.getState().openRestModal({
        label: rest.restLabel || hostName,
        allowShort: rest.allowShortRest,
        ...rest.restTerms(),
        ...(where.kind === 'object' ? { map: where.mapId, at: where.object.offset } : {})
      })
    }
  },
  'builtin'
)

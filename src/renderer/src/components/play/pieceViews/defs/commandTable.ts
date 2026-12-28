import { Crown } from 'lucide-react'
import type { CommandTablePieceView } from '@shared/game/views'
import { usePlayMode } from '../../state/playModeStore'
import { registerPieceView } from '../registry'

registerPieceView<CommandTablePieceView>(
  {
    id: 'command_table',
    icon: Crown,
    open: ({ view, hostName }) => {
      const table = view.provider
      usePlayMode.getState().enterCommandTable({
        title: table.title || hostName,
        subtitle: table.subtitle || undefined,
        factionId: table.factionId,
        requiredRank: table.requiredRank,
        backdropImage: table.backdropImage || null,
        returnTo: 'explore'
      })
    }
  },
  'builtin'
)

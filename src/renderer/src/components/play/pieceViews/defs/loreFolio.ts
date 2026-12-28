import { BookOpen } from 'lucide-react'
import type { LoreFolioView } from '@shared/game/views'
import { usePlayMode } from '../../state/playModeStore'
import { registerPieceView } from '../registry'

registerPieceView<LoreFolioView>(
  {
    id: 'lore_folio',
    icon: BookOpen,
    open: ({ view, hostName, hostImage }) => {
      const source = view.provider
      usePlayMode.getState().openLorePlate({
        title: source.name || hostName,
        image: source.image || hostImage || null,
        markdown: source.description
      })
    }
  },
  'builtin'
)

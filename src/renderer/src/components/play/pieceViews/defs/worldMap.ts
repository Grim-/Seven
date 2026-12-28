import { Map as MapIcon } from 'lucide-react'
import type { WorldMapPieceView } from '@shared/game/views'
import { registerPieceView } from '../registry'

registerPieceView<WorldMapPieceView>(
  {
    id: 'world_map',
    icon: MapIcon,
    screenId: 'world_map',
    defaultSize: { w: 640, h: 520 }
  },
  'builtin'
)

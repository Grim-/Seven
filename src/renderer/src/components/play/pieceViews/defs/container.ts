import { PackageOpen } from 'lucide-react'
import type { ContainerPieceView } from '@shared/game/views'
import { toast } from '../../../../store/toasts'
import { usePlayMode } from '../../state/playModeStore'
import { registerPieceView } from '../registry'

registerPieceView<ContainerPieceView>(
  {
    id: 'container',
    icon: PackageOpen,
    open: ({ view, where, hostName }) => {
      if (where.kind === 'object') {
        usePlayMode.getState().openLootModal({
          sourceKind: 'object',
          mapId: where.mapId,
          objectId: where.object.id,
          title: view.subject || hostName
        })
        return
      }
      if (where.sheet) {
        usePlayMode.getState().openLootModal({
          sourceKind: 'npc',
          npcSheet: where.sheet,
          title: view.subject || hostName
        })
        return
      }
      toast.info(hostName, 'This container must be placed in the world to open.')
    }
  },
  'builtin'
)

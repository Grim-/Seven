import { Flame } from 'lucide-react'
import { CampSite } from '@shared/game/components'
import { usePlayMode } from '../state/playModeStore'
import { registerVerbRunner } from './registry'

registerVerbRunner('rest', CampSite, {
  icon: Flame,
  run: ({ mapId, object }, camp) =>
    usePlayMode.getState().openRestModal({
      label: camp.label || object.name,
      allowShort: true,
      ...camp.restTerms(),
      map: mapId,
      at: object.offset
    })
})

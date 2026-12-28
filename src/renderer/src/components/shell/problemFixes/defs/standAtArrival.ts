import { MapPin } from 'lucide-react'
import { STAND_AT_ARRIVAL } from '@shared/game/arrivals'
import { engine } from '../../../../lib/ipc'
import { registerProblemFix } from '../registry'

registerProblemFix({
  id: STAND_AT_ARRIVAL,
  label: 'Stand them where arrivals do',
  icon: MapPin,
  run: ({ id, map, token }) => engine('saves.standAtArrival', { id, map, token })
})

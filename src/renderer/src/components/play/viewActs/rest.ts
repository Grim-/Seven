import { toast } from '../../../store/toasts'
import { usePlayMode } from '../state/playModeStore'
import { registerViewAct } from './registry'

/** How a rest the engine has carried out went. */
registerViewAct('rested', (data) => {
  const message = String(data.message ?? '')
  if (data.ambushed !== true) return void toast.success(data.kind === 'long' ? 'Long Rest' : 'Short Rest', message)
  toast.error('Camp Ambush!', message)
  if (typeof data.ambushEventId === 'string' && data.ambushEventId) {
    usePlayMode.getState().showEventBanner({
      eventId: data.ambushEventId,
      title: typeof data.ambushEventTitle === 'string' && data.ambushEventTitle ? data.ambushEventTitle : 'Camp Ambush',
      premise: message,
      isAmbush: true
    })
  }
})

registerViewAct('open_rest_point', (data, { host }) => {
  usePlayMode.getState().openRestModal({
    label: typeof data.label === 'string' ? data.label : '',
    allowShort: data.allowShort !== false,
    allowLong: data.allowLong !== false,
    costGold: typeof data.costGold === 'number' ? Math.max(0, data.costGold) : 0,
    setsRespawn: data.setsRespawn !== false,
    wellRestedBuff: typeof data.wellRestedBuff === 'string' ? data.wellRestedBuff : '',
    safe: data.safe !== false,
    map: host.map.id
  })
})

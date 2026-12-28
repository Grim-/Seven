import { engine } from '../../../lib/ipc'
import { failed } from '../../../lib/notify'
import { toast } from '../../../store/toasts'
import { usePlayMode } from '../state/playModeStore'
import { registerViewAct } from './registry'

function runCampRest(
  kind: 'short' | 'long',
  data: Record<string, unknown>,
  host: { save: { id: string } | null; map: { id: string; space: string }; tokens: { visitor: { sheet: string; game?: unknown }; at: { x: number; y: number } }[] }
): void {
  if (!host.save) return
  const sheets = host.tokens.filter((t) => Boolean(t.visitor.game)).map((t) => t.visitor.sheet)
  const leaderAt = host.tokens[0]?.at
  void engine('saves.rest', {
    id: host.save.id,
    kind,
    sheets,
    safe: data.safe === true,
    setRespawn: data.setsRespawn === true,
    ambushModifier: typeof data.ambushModifier === 'number' ? data.ambushModifier : 1,
    wellRestedBuff: typeof data.wellRestedBuff === 'string' ? data.wellRestedBuff : '',
    label: typeof data.label === 'string' && data.label ? data.label : 'Field Camp',
    map: host.map.id,
    spot: leaderAt ? { map: host.map.id, layer: host.map.space, at: leaderAt } : undefined
  })
    .then((res) => {
      if (res.ambushed) {
        toast.error('Camp Ambush!', res.message)
        if (res.ambushEventId) {
          usePlayMode.getState().showEventBanner({
            eventId: res.ambushEventId,
            title: res.ambushEventTitle || 'Camp Ambush',
            premise: res.message,
            isAmbush: true
          })
        }
      } else {
        toast.success(kind === 'long' ? 'Long Rest' : 'Short Rest', res.message)
      }
    })
    .catch(failed(`Could not take a ${kind} rest`))
}

registerViewAct('short_rest', (data, { host }) => {
  runCampRest('short', data, host)
})

registerViewAct('long_rest', (data, { host }) => {
  runCampRest('long', data, host)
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

import { GameEntity } from '@shared/game/core'
import { planTravel, transitDistance } from '@shared/game/components'
import { DoorOpen } from 'lucide-react'
import { Button } from '../../ui'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import { useBusy } from '../../../lib/useBusy'
import { closePlay, showPlay } from '../playStore'
import { registerViewAct } from './registry'
import { passTime } from '../time'

function GoButton({ map, go }: { map: string; go: () => Promise<unknown> }) {
  const names = useLive(() => engine('maps.list'), 'maps.changed')
  const [busy, run] = useBusy()
  const name = names?.find((m) => m.id === map)?.name ?? map
  return (
    <Button variant="primary" icon={<DoorOpen />} className="self-start" disabled={busy} onClick={() => void run(() => go().then(closePlay), 'Could not go there')}>
      Go to {name}
    </Button>
  )
}

registerViewAct('change_map', (data, { host, title, token }) => {
  const map = String(data.map ?? '')
  if (!map || !token) return undefined
  const def = host.catalog?.time(host.save?.clockId ?? '') ?? host.catalog?.times()[0] ?? null
  const authored = Number(data.seconds) > 0 ? Number(data.seconds) : (def?.defaultExitSeconds ?? 0)
  const members = (host.save?.party ?? [token.visitor.sheet]).flatMap(id => {
    const game = host.tokens.find(t => t.visitor.sheet === id)?.visitor.game
    return game && host.catalog ? [GameEntity.fromRecord(game, host.catalog)] : []
  })
  const plan = planTravel(members, transitDistance(authored), null, host.save?.flags)
  if (typeof plan === 'string') throw new Error(plan)
  const go = () =>
    host.goTo(token.visitor.token, map, String(data.place ?? '')).then(() => {
      if (host.save && plan.seconds > 0) passTime(host.save.id, host.tokens, plan.seconds, 'travel')
    })
  if (data.button !== true) return go()
  showPlay(title, <GoButton map={map} go={go} />)
  return undefined
})

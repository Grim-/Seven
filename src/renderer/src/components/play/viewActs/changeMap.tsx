import { createComponent } from '@shared/game/core'
import { ChangeMap } from '@shared/game/components/world/ChangeMap'
import { PassagePiece } from '@shared/game/components/world/Passage'
import type { DestinationRecord } from '@shared/game/crossing'
import { partyMembers } from '@shared/game/save'
import { DoorOpen } from 'lucide-react'
import { Button } from '../../ui'
import { useMapIn } from '../../maps/useMap'
import { useBusy } from '../../../lib/useBusy'
import { cross } from '../cross'
import { closePlay, showPlay } from '../playStore'
import { registerViewAct } from './registry'

function GoButton({ world, map, label, go }: { world: string; map: string; label?: string; go: () => Promise<unknown> }) {
  const [busy, run] = useBusy()
  const name = useMapIn(world, map)?.name ?? map
  return (
    <Button variant="primary" icon={<DoorOpen />} className="self-start" disabled={busy} onClick={() => void run(() => go().then(closePlay), 'Could not go there')}>
      {label || `Go to ${name}`}
    </Button>
  )
}

// Only a Change Map left for them to choose comes here; one that sends them straight away is carried out where it happens.
registerViewAct('change_map', (data, { host, title, token }) => {
  const piece = createComponent({ ...data, type: ChangeMap.type })
  const to: DestinationRecord | null = piece instanceof ChangeMap ? piece.destination() : null
  if (!token || !to || !(piece instanceof ChangeMap)) return undefined
  const clock = host.catalog?.time(host.save?.clockId ?? '') ?? host.catalog?.times()[0] ?? null
  const go = () => cross(host.world, { who: [token.visitor.token], to, by: title, seconds: piece.seconds || (clock?.defaultExitSeconds ?? 0) })
  showPlay(title, <GoButton world={host.world} map={String(data.map || data.place || '')} go={go} />)
  return undefined
})

registerViewAct('passage', (data, { host, title, token }) => {
  const piece = createComponent({ ...data, type: PassagePiece.type })
  if (!token || !(piece instanceof PassagePiece)) return undefined
  const currentMap = String(data.currentMap ?? '')
  const to = piece.destination(undefined, currentMap)
  if (!to) return undefined
  const party = host.save ? partyMembers(host.save) : []
  const who = party.includes(token.visitor.token) ? party : [token.visitor.token]
  const clock = host.catalog?.time(host.save?.clockId ?? '') ?? host.catalog?.times()[0] ?? null
  const seconds = piece.mode === 'layer' ? piece.seconds : (piece.seconds || (clock?.defaultExitSeconds ?? 0))
  const go = () => cross(host.world, { who, to, by: piece.actionLabel || title, seconds })
  showPlay(title, <GoButton world={host.world} map={piece.targetMapId || currentMap} label={piece.actionLabel || undefined} go={go} />)
  return undefined
})

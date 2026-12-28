import { parentOf } from '@shared/game/geography'
import { entranceSpot, mapObjects, placeContext, placePath, placeRef, placeSpot } from '@shared/maps'
import { mapSpace } from '@shared/mapLayers/completeMap'
import { Markdown } from '../chat/Markdown'
import type { EntrySurfaceProps } from '../../registries/kinds'
import { EmptyState } from '../ui'
import { EntryCard, Loading } from '../entries/EntryCard'
import { LinkFaceList } from '../entries/LinkFaces'
import { engine } from '../../lib/ipc'
import { useLive } from '../../lib/useLive'
import { cn } from '../../lib/cn'
import { MapCanvas } from './MapCanvas'
import { placeName } from './placeShapes'
import { usePlaceRecords } from './usePlaceRecords'
import { useHeldMap } from './useMap'
import { usePresence } from './usePresence'
import { PresenceMarkers } from './PresenceMarkers'

function PlaceBody({ id, large }: { id: string; large: boolean }) {
  const { world, key } = placeRef(id)
  const places = usePlaceRecords(world)
  const found = useLive(() => engine('maps.withPlace', { world, place: key }), 'worlds.changed')
  const held = useHeldMap(world, found)
  const here = usePresence(world)
  const place = places[key]
  if (!place) return <Loading />
  // Where it is: in front of its first door, else at its object.
  const entry = found?.use.entrances?.[key]
  const at = found && (placeSpot(found.use, key) ?? (entry && mapObjects(found.use.instance.layers).some((o) => o.id === entry.object) ? entranceSpot(found.use.instance, entry) : null))
  const now = typeof place.Now === 'string' ? place.Now : ''
  const files = typeof place.Files === 'string' ? place.Files : ''
  return (
    <div className={cn('grid gap-3', found && at && (large ? 'grid-cols-[minmax(0,1fr)_320px]' : 'grid-cols-[150px_minmax(0,1fr)]'))}>
      {found && held && at && <MapCanvas map={mapSpace(placeContext({ ...found.use, instance: held.outline }, places, parentOf(places, key), {}), at.layer)} held={held} focus={{ at: at.at, seq: 1 }} placeObjects={new Map(Object.entries(found.use.entrances ?? {}).map(([id, entry]) => [entry.object, id]))} places={places} here={here} still={!large} selected={key} className={cn('notch-sm tone-panel-60', large ? 'h-[60vh]' : 'h-32')} />}
      <div className="flex min-w-0 flex-col gap-2">
        <div className="font-ui text-[11px] text-dim">{placePath(places, key).map((k) => placeName(places, k)).join(' › ')}</div>
        {now ? <Markdown text={now} className="border border-secondary-ink/25 bg-secondary-ink/[0.04] px-2.5 py-1.5 text-[12.5px] leading-relaxed text-ink/90" /> : <div className="text-[12px] text-faint">Nothing is happening here.</div>}
        {here[key]?.length ? (
          <span className="flex gap-1.5">
            <PresenceMarkers visitors={here[key]} />
          </span>
        ) : null}
        <LinkFaceList text={files} />
      </div>
    </div>
  )
}

export function PlaceChat({ id }: EntrySurfaceProps) {
  const { world, key } = placeRef(id)
  const places = usePlaceRecords(world)
  if (!places[key]) return <EmptyState title="Removed">This place no longer exists.</EmptyState>
  return (
    <EntryCard title={placeName(places, key)} tag="place">
      <PlaceBody id={id} large={false} />
    </EntryCard>
  )
}

export function PlaceStage({ id }: EntrySurfaceProps) {
  return <PlaceBody id={id} large />
}

export function PlaceWidget({ id }: EntrySurfaceProps) {
  return <PlaceBody id={id} large={false} />
}

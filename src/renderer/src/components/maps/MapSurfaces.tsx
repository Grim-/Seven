import type { ReactNode } from 'react'
import type { HeldMap } from '@shared/mapLayers'
import { mapBounds, type MapData, type MapSpace } from '@shared/maps'
import { mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import type { EntrySurfaceProps } from '../../registries/kinds'
import { EmptyState } from '../ui'
import { EntryCard, Loading } from '../entries/EntryCard'
import { MapCanvas } from './MapCanvas'
import { MapLayerSwitcher } from './MapLayerSwitcher'
import { LiveMapCanvas } from './studio/LiveMapCanvas'
import { useMapSpace } from './useMapSpace'
import { useHeldMapOf } from './useMap'

/** A map's outline and the map held a chunk at a time, so a view draws only the chunks it shows. */
function Loaded({ id, children }: { id: string; children: (map: MapData, held: HeldMap) => ReactNode }) {
  const { read, held } = useHeldMapOf(id)
  if (read.error) return <EmptyState title="Could not load map">{read.error}</EmptyState>
  if (read.outline === null || (read.outline && !held)) return <Loading />
  if (!read.outline || !held) return <EmptyState title="Removed">This map no longer exists.</EmptyState>
  return <>{children(read.outline.map, held)}</>
}

/** A map's first space, for a card or picture of it; nothing drawn (said so) when it has no map layer. */
function FirstSpace({ map, children }: { map: MapData; children: (space: MapSpace) => ReactNode }) {
  const first = mapSpaces(map)[0]
  if (!first) return <EmptyState title="No map layer">This map has nothing to show.</EmptyState>
  return <>{children(mapSpace(map, first.id))}</>
}

/** A map seen whole: one space at a time, switched between, each with its camera remembered. */
function SpacesStage({ map, held }: { map: MapData; held: HeldMap }) {
  const place = `map.stage.${map.id}`
  const shown = useMapSpace(map, place)
  if (!shown.space) return <EmptyState title="No map layer">This map has nothing to show.</EmptyState>
  return (
    <div className="relative h-full min-h-[60vh] w-full">
      <LiveMapCanvas map={shown.space} held={held} edge={false} place={place} focus={shown.focus} className="h-full w-full" />
      <MapLayerSwitcher map={map} held={held} active={shown.space.space} onPick={shown.goTo} className="absolute bottom-3 left-3 z-30" />
    </div>
  )
}

export function MapChat({ id }: EntrySurfaceProps) {
  return (
    <Loaded id={id}>
      {(map, held) => (
        <FirstSpace map={map}>
          {(space) => (
            <EntryCard title={map.name} tag="map" aside={<span className="font-ui text-[11px] text-faint">{mapBounds(space).w}×{mapBounds(space).h}</span>}>
              <MapCanvas map={space} held={held} still className="h-56 tone-panel-60" />
            </EntryCard>
          )}
        </FirstSpace>
      )}
    </Loaded>
  )
}

export function MapStage({ id }: EntrySurfaceProps) {
  return <Loaded id={id}>{(map, held) => <SpacesStage map={map} held={held} />}</Loaded>
}

export function MapWidget({ id }: EntrySurfaceProps) {
  return <Loaded id={id}>{(map, held) => <FirstSpace map={map}>{(space) => <MapCanvas map={space} held={held} still className="h-full min-h-32 w-full" />}</FirstSpace>}</Loaded>
}

/** A small still picture of a map, from any map held a chunk at a time. */
export function MapPicture({ map, held }: { map: MapData; held: HeldMap }) {
  return <FirstSpace map={map}>{(space) => <MapCanvas map={space} held={held} still className="pointer-events-none h-full w-full" />}</FirstSpace>
}

export function MapThumb({ id }: { id: string; large?: boolean }) {
  return <Loaded id={id}>{(map, held) => <MapPicture map={map} held={held} />}</Loaded>
}

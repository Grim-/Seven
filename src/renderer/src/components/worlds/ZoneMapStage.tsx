import { useId, useState } from 'react'
import { placePath, regionPath, type WorldMapUse } from '@shared/maps'
import { recordKey, type WorldEntity } from '@shared/world'
import { MapCells } from '@shared/game/cells/MapCells'
import { mapSpaces } from '@shared/mapLayers/completeMap'
import { leaveKey } from '../../store/unsaved'
import { WorldMapView, type AtlasCreation } from '../maps/WorldMapView'
import { BrowsePick, Button, EmptyState, Field, Modal } from '../ui'
import { LinkTextarea } from '../data/LinkTextarea'
import { WorldMapPick } from './WorldRegionPick'
import type { AtlasTarget } from './AtlasInspector'

interface Route {
  map: string
  inside: string | null
  target: AtlasTarget | null
  creation?: AtlasCreation
}

function AtlasDialog({ world, initial, close }: { world: string; initial: Route; close: () => void }) {
  const [route, setRoute] = useState(initial)
  const workKey = useId()
  return (
    <Modal open wide title="World Atlas" onClose={() => leaveKey(workKey, close)} bodyClassName="p-0">
      <div className="flex h-[78vh] min-w-0">
        <WorldMapView world={world} mapId={route.map} inside={route.inside} initialTarget={route.target} workKey={workKey}
          creation={route.creation} onMap={(map, inside, target) => setRoute({ map, inside, target })} />
      </div>
    </Modal>
  )
}

export function AtlasMapStage({ world, use, inside, target }: {
  world: string
  use: WorldMapUse
  inside: string | null
  target: AtlasTarget
}) {
  const [open, setOpen] = useState(false)
  const doors = use.entrances?.[target.key]?.doors ?? []
  const cells = Object.values(use.cellRegions ?? {}).filter(key => key === target.key)
  return (
    <div className="flex flex-wrap items-center gap-2 border-y border-line py-2 text-sm">
      <span className="text-dim">{use.instance.name}</span>
      {target.kind === 'region' ? <span>{cells.length} cells</span> :
        <span>{doors.map(door => door.label).join(' · ') || 'No entrance bound'}</span>}
      <Button size="sm" onClick={() => setOpen(true)}>Edit in Atlas</Button>
      {open && <AtlasDialog world={world} initial={{ map: use.map, inside, target }} close={() => setOpen(false)} />}
    </div>
  )
}

export function CreateZonePane({
  world, kind, mapUses, mapNameOf, places, regions, initialRegion = '', initialParent = '', onCreated, onCancel
}: {
  world: string
  kind: AtlasTarget['kind']
  mapUses: WorldMapUse[]
  mapNameOf: (id: string) => string
  places: Record<string, WorldEntity>
  regions: Record<string, WorldEntity>
  initialRegion?: string
  initialParent?: string
  onCreated: (key: string) => void
  onCancel: () => void
}) {
  const [name, setName] = useState('')
  const [parent, setParent] = useState(initialParent)
  const [mapId, setMapId] = useState('')
  const [route, setRoute] = useState<Route | null>(null)
  const territory = kind === 'region'
  const records = territory ? regions : places
  const path = territory ? regionPath : placePath
  const inside = territory ? null : parent || null
  const doors = inside ? mapUses.find(u => u.entrances?.[inside])?.entrances?.[inside]?.doors ?? [] : []
  const eligible = inside ? mapUses.filter(u => doors.some(d => d.destination === u.map)) : mapUses
  const preferred = territory ? parent : initialRegion
  const use = eligible.find(u => u.map === mapId) ??
    eligible.find(u => Object.values(u.cellRegions ?? {}).includes(preferred)) ?? eligible[0]
  const key = recordKey(name.trim())
  const duplicate = Object.hasOwn(records, key)
  // A region is painted on cells: the map needs them in at least one of its map layers.
  const painted = Boolean(use && mapSpaces(use.instance).some((l) => MapCells.of({ layers: use.instance.layers, space: l.id }).any))
  const unavailable = !name.trim() || !key || duplicate || (territory && !painted)
  const begin = () => {
    if (!use || unavailable) return
    const record = { key, name: name.trim() }
    const creation = territory ? { region: { ...record, parent }, onCreated } : { place: record, onCreated }
    setRoute({ map: use.map, inside, target: null, creation })
  }
  return (
    <div className="flex max-w-lg flex-col gap-3">
      <Field label={territory ? 'Region name' : 'Place name'}>
        <LinkTextarea autoFocus rolls={false} rows={1} value={name} onValue={setName}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); begin() } }} />
      </Field>
      {duplicate && <span className="text-warn">Choose a unique name.</span>}
      <BrowsePick placeholder={territory ? 'No parent Region' : 'No parent Place'} value={parent || null}
        options={Object.keys(records).map(id => ({
          value: id, group: 'Parent', label: path(records, id).map(k => String(records[k]?.Name || k)).join(' › ')
        }))}
        onChange={id => { setParent(id ?? ''); setMapId('') }} />
      {use ? <WorldMapPick uses={eligible} mapNameOf={mapNameOf} value={use.map} onChange={setMapId} /> :
        <EmptyState title="No available map">{inside ? 'Bind an entrance on the parent Place first.' : 'Attach a map to this world first.'}</EmptyState>}
      {territory && use && !painted && <span className="text-warn">This world map has no cells to paint.</span>}
      <div className="flex gap-2">
        <Button disabled={!use || unavailable}
          onClick={begin}>{territory ? 'Paint cells' : 'Place object'}</Button>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
      </div>
      {route && <AtlasDialog world={world} initial={route} close={() => setRoute(null)} />}
    </div>
  )
}

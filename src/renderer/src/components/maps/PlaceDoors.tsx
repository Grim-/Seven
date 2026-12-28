import { useEffect, useMemo, useState } from 'react'
import { DoorOpen, Layers, MapPin, Plus } from 'lucide-react'
import type { HeldMap } from '@shared/mapLayers'
import { InteractionPoint } from '@shared/game/components/InteractionPoint'
import { enterLabel, parentOf, type PlaceDoor, type PlaceEntrance } from '@shared/game/geography'
import { mapInPlay, objectCenter, placeContext, type Flags, type MapData, type MapLayerData, type ObjectLayerData, type WorldMapUse } from '@shared/maps'
import { mapLayerHolding, mapSpace, mapSpaces } from '@shared/mapLayers/completeMap'
import type { Point } from '@shared/shapes'
import { failed } from '../../lib/notify'
import { LinkTextarea } from '../data/LinkTextarea'
import { BrowsePick, Button } from '../ui'
import { openPlaceStageSlate } from '../worlds/usePlaceStage'
import { WorldMapPick } from '../worlds/WorldMapPick'
import { EntrancePointPicker, type ShowEntranceCanvas } from './EntrancePointPicker'
import { PointPreview } from './pointPreview'
import { CollisionFootprintEditor } from './CollisionFootprintEditor'
import { CollisionTypeSelect } from '../game/CollisionTypeSelect'
import { useGameCatalog } from '../game/useGameCatalog'

const absolute = (p: Point, center: Point) => ({ x: p.x + center.x, y: p.y + center.y })
const relative = (p: Point, center: Point) => ({ x: p.x - center.x, y: p.y - center.y })
/** Which space of which map a door arrives in, as one key. */
const arrivalKey = (map: string, layer: string) => map + '\n' + layer

interface Placement {
  step: 'entrance' | 'arrival' | 'exit'
  editing?: PlaceDoor
  entrance?: Point
  destination?: string
  /** The map layer of the destination arrived in; its first until one is picked. */
  destinationLayer?: string
  arrival?: Point
  exit?: Point
}

interface Props {
  world?: string
  showCanvas: ShowEntranceCanvas
  map: MapData
  use: WorldMapUse
  uses: WorldMapUse[]
  /** Each of the world's maps held a chunk at a time, by map id (null while it can't be read). */
  heldOf: (map: string) => HeldMap | null
  inside: string | null
  flags: Flags
  locked: boolean
  object: ObjectLayerData
  places: Record<string, Record<string, unknown>>
  change: (key: string, entry: PlaceEntrance | null) => Promise<void>
  onChangeObject?: (next: ObjectLayerData) => void
  /** Jump to the bound Place's inspector (`AtlasInspector`). */
  onInspectPlace?: (placeKey: string) => void
  /** Jump from the Place inspector straight to configuring this physical Map Object. */
  onInspectObject?: (objectId: string) => void
  /** 1-click create & bind a new Place from this unbound Map Object. */
  onMakePlace?: () => void
  openMap: (id: string, parent: string) => void
}

export function PlaceDoors({
  world = '',
  showCanvas,
  map,
  use,
  uses,
  heldOf,
  inside,
  object,
  places,
  change,
  onChangeObject,
  onMakePlace,
  locked,
  flags,
  openMap
}: Props) {
  const bound = Object.keys(use.entrances ?? {}).find(id => use.entrances?.[id].object === object.id)
  const [selected, setSelected] = useState('')
  const key = bound ?? selected
  const original = use.entrances?.[key]
  const [draft, setDraft] = useState<PlaceEntrance | null>(null)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')
  const entry: PlaceEntrance = draft ?? original ?? { object: object.id, collision: object.collision ?? '', doors: [] }
  const center = objectCenter(object, map.layers)
  const name = String(places[key]?.Name ?? key)
  const available = Object.keys(places).filter(id => parentOf(places, id) === inside && !uses.some(u => u.entrances?.[id]))
  const [tool, setTool] = useState<Placement | null>(null)
  const destinations = new Set(entry.doors.map(d => d.destination))
  const arrivals = [...new Set(entry.doors.map(d => arrivalKey(d.destination, d.destinationLayer)))]
  const outsideLayer = mapLayerHolding(map.layers, object.id)?.id ?? null
  const missingChild = uses.flatMap(u => Object.keys(u.entrances ?? {}).filter(id =>
    parentOf(places, id) === key && !destinations.has(u.map)))
  const hasChildren = uses.some(u => Object.keys(u.entrances ?? {}).some(id => parentOf(places, id) === key))
  const candidate = useMemo(() => {
    if (!bound || !original || original.collision === entry.collision) return use
    return { ...use, entrances: { ...use.entrances, [bound]: { ...original, collision: entry.collision } } }
  }, [bound, original, use, entry.collision])
  const catalog = useGameCatalog()
  /** Where points can go in one space (map layer `layer`) of a map the world uses, as shown inside `parent`; none while it can't be read or has no such space. */
  const preview = (u: WorldMapUse, parent: string | null, layer: string | null) => {
    const liveUse = u.map === map.id ? { ...u, instance: map } : u
    const held = heldOf(u.map)
    if (!catalog || !held || !layer || !mapSpaces(liveUse.instance).some(l => l.id === layer)) return undefined
    return new PointPreview(mapSpace(mapInPlay(placeContext(liveUse, places, parent, flags), liveUse, flags, () => ({})), layer), held, catalog)
  }
  const useOf = (id: string) => {
    const found = uses.find(u => u.map === id)
    return found && (found.map === map.id ? candidate : found)
  }
  const hasDoors = entry.doors.length > 0
  const needsOutside = hasDoors || !!tool
  const outside = useMemo(() => needsOutside ? preview(candidate, inside, outsideLayer) : undefined, [needsOutside, candidate, map, inside, outsideLayer, places, flags, catalog])
  const targets = useMemo(() => new Map(entry.doors.map(d => {
    const target = useOf(d.destination)
    return [arrivalKey(d.destination, d.destinationLayer), target && preview(target, key, d.destinationLayer)]
  })), [uses, candidate, key, places, flags, catalog, JSON.stringify(arrivals)])
  const targetOf = (door: PlaceDoor) => targets.get(arrivalKey(door.destination, door.destinationLayer))
  const destination = tool?.destination
  const destinationUse = destination ? useOf(destination) : undefined
  const destinationLayer = destinationUse ? (tool?.destinationLayer ?? mapSpaces(destinationUse.instance)[0]?.id ?? null) : null
  const currentTarget = destination && destinationLayer ? targets.get(arrivalKey(destination, destinationLayer)) : undefined
  const interior = useMemo(() => {
    if (!destinationUse || currentTarget) return currentTarget
    return preview(destinationUse, key, destinationLayer)
  }, [destinationUse, destinationLayer, currentTarget, map.id, key, places, flags, catalog])
  // The arrival can be put in any map layer of the destination: the switcher goes to one, and the arrival is placed again there.
  const arrivalSpaces = useMemo(() => destinationUse && tool ? {
    map: destinationUse.instance,
    pick: (layer: MapLayerData) => setTool({ ...tool, destinationLayer: layer.id, arrival: undefined })
  } : undefined, [destinationUse, tool])
  // Each preview reads the ground under the points it is asked about; what is shown follows as it does.
  const [, setReads] = useState(0)
  useEffect(() => {
    const stops = [outside, interior, ...targets.values()].flatMap((p) => (p ? [p.listen(() => setReads((n) => n + 1))] : []))
    return () => stops.forEach((stop) => stop())
  }, [outside, interior, targets])
  const placement = () => {
    if (!tool || !outside || locked || saving) return null
    const { step, editing, entrance, exit, arrival } = tool
    const close = () => setTool(null)
    const finish = (values: Partial<PlaceDoor>) => {
      if (editing) {
        setDraft({ ...entry, doors: entry.doors.map(d => d.id === editing.id ? { ...d, ...values } : d) })
      } else {
        if (!entrance || !exit || !destination || !arrival || !outside.valid(entrance) ||
          !outside.valid(exit) || !interior?.valid(arrival)) return
        const id = crypto.randomUUID()
        const door: PlaceDoor = {
          id, label: 'Entrance ' + (entry.doors.length + 1),
          approach: { type: InteractionPoint.type, action: id, ...relative(entrance, center) },
          returnOffset: relative(exit, center), destination, destinationLayer: interior.map.space, arrival
        }
        setDraft({ ...entry, doors: [...entry.doors, door] })
      }
      close()
    }
    if (step === 'arrival') {
      const maps = (
        <WorldMapPick
          world={world || undefined}
          value={destination ?? null}
          clearable={false}
          placeholder="Choose destination map…"
          onChange={(nextMap) => nextMap && setTool({ ...tool, destination: nextMap, destinationLayer: undefined, arrival: undefined })}
        />
      )
      if (!interior) return <div className="flex flex-col gap-2 text-alert"><span>Destination unavailable.</span>{maps}<Button onClick={close}>Cancel</Button></div>
      return <EntrancePointPicker key={step} show={showCanvas} label={editing ? 'Move arrival' : '2/3 · Choose a map and place arrival'}
        maps={maps} preview={interior} spaces={arrivalSpaces} point={arrival}
        change={p => setTool({ ...tool, arrival: p })}
        close={close} back={editing ? undefined : () => setTool({ ...tool, step: 'entrance' })}
        action={editing ? 'Use arrival' : 'Place exit'}
        confirm={() => {
          if (!arrival || !destination || !interior?.valid(arrival)) return
          if (editing) finish({ destination, destinationLayer: interior.map.space, arrival })
          else setTool({ ...tool, step: 'exit' })
        }} />
    }
    const entering = step === 'entrance'
    const point = entering ? entrance : exit
    return <EntrancePointPicker key={step} show={showCanvas} preview={outside} point={point}
      label={entering ? (editing ? 'Move entrance' : '1/3 · Place entrance') :
        (editing ? 'Move exit return point' : '3/3 · Place exit return point')}
      reference={(entering ? exit : entrance) ?? center}
      change={p => setTool(entering ? { ...tool, entrance: p } : { ...tool, exit: p })}
      close={close} back={editing || entering ? undefined : () => setTool({ ...tool, step: 'arrival' })}
      action={editing ? 'Use point' : entering ? 'Choose destination' : 'Add entrance and exit'}
      confirm={() => {
        if (!point) return
        if (entering && !editing) setTool({ ...tool, step: 'arrival', destination: destination ?? map.id })
        else if (entering && editing) finish({ approach: { ...editing.approach, ...relative(point, center) } })
        else finish({ returnOffset: relative(point, center) })
      }} />
  }
  const save = async (next: PlaceEntrance | null) => {
    setSaving(true)
    setFailure('')
    try {
      await change(key, next)
      setDraft(null)
      setSelected('')
    } catch (error) {
      setFailure(String(error))
      failed('Could not save entrances')(error)
    } finally {
      setSaving(false)
    }
  }
  const invalid = missingChild.length > 0 || entry.doors.some(door =>
    !door.label.trim() || !outside || !outside.valid(absolute(door.approach, center)) ||
    !outside.valid(absolute(door.returnOffset, center)) || !targetOf(door)?.valid(door.arrival))
  return (
    <fieldset className="flex min-w-0 flex-col gap-2 font-ui text-[12px]" disabled={locked || saving}>
      {!bound && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-1.5">
            <div className="min-w-0 flex-1">
              <BrowsePick
                value={selected || null}
                placeholder="Bind an existing Place…"
                options={available.map((id) => ({ value: id, label: String(places[id].Name || id), group: 'Unbound Places' }))}
                onChange={(id) => {
                  setSelected(id ?? '')
                  setDraft(null)
                }}
              />
            </div>
            {onMakePlace && (
              <Button
                size="sm"
                variant="secondary"
                icon={<Plus className="h-3.5 w-3.5 text-accent" />}
                onClick={onMakePlace}
                title="Create a new World Place from this object and bind it immediately"
              >
                Make Place
              </Button>
            )}
          </div>
          {selected && (
            <Button
              size="sm"
              variant="primary"
              icon={<MapPin className="h-3.5 w-3.5" />}
              onClick={() => void save({ object: object.id, collision: object.collision ?? '', doors: [] })}
              className="self-start"
            >
              Bind to {String(places[selected]?.Name || selected)}
            </Button>
          )}
        </div>
      )}

      {bound && (
        <>
          {/* CLEAR ENTRY MODE & BIDIRECTIONAL BRIDGE BANNER */}
          <div className="flex flex-col gap-1.5 border border-line/55 tone-well-50 p-2">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <div className="flex min-w-0 items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" />
                <strong className="truncate text-[12.5px] text-ink">{name}</strong>
                <span className="shrink-0 border border-accent/40 bg-accent/10 px-1.5 py-0.5 font-label text-[9px] font-bold caps-5 text-accent">
                  {hasDoors ? `Interior Map (${entry.doors.length})` : 'Visual Scene'}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                {world && (
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<Layers className="h-3 w-3 text-secondary-ink" />}
                    onClick={() => openPlaceStageSlate(world, bound, name, { preview: true })}
                    title="Edit Visual Scene Stage (backdrop, camera, VFX, audio & click props)"
                  >
                    Stage
                  </Button>
                )}
              </div>
            </div>
            <span className="text-[10.5px] text-dim">
              {hasDoors
                ? 'Entering walks through a door onto its interior map (and previews inside when zoomed in).'
                : 'No interior tile map doors — entering opens this Place’s Illustrated Visual Scene.'}
            </span>
          </div>

          <CollisionTypeSelect value={entry.collision} onChange={(collision) => setDraft({ ...entry, collision: collision ?? '' })} />
          {Boolean(entry.collision) && onChangeObject && (
            <CollisionFootprintEditor
              object={{ ...object, collision: entry.collision }}
              onChange={(collisionBox) => onChangeObject({ ...object, collisionBox })}
            />
          )}

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="font-label text-[10px] font-bold caps-8 text-dim">
              Interior Map Doors {entry.doors.length > 0 ? `(${entry.doors.length})` : '(Optional)'}
            </span>
            <Button
              size="sm"
              variant="secondary"
              icon={<DoorOpen className="h-3.5 w-3.5 text-accent" />}
              onClick={() => setTool({ step: 'entrance' })}
            >
              + Map Door
            </Button>
          </div>
          {placement()}
          {!tool &&
            entry.doors.map((door, index) => {
              const target = targetOf(door)
              const patch = (values: Partial<PlaceDoor>) => setDraft({ ...entry, doors: entry.doors.map((d) => (d.id === door.id ? { ...d, ...values } : d)) })
              const entrance = absolute(door.approach, center)
              const exit = absolute(door.returnOffset, center)
              const edit = (step: Placement['step']) =>
                setTool({
                  step,
                  editing: door,
                  entrance,
                  exit,
                  destination: target ? door.destination : map.id,
                  destinationLayer: target ? door.destinationLayer : undefined,
                  arrival: target ? door.arrival : undefined
                })
              const move = (to: number) => {
                const doors = [...entry.doors]
                doors.splice(index, 1)
                doors.splice(to, 0, door)
                setDraft({ ...entry, doors })
              }
              return (
                <div key={door.id} className="flex flex-col gap-1.5 border border-line/50 tone-well-50 p-2">
                  <span className="truncate font-semibold text-accent">
                    {enterLabel(name, door, target ? target.map.name + ' · ' + (target.map.layers[0]?.name ?? '') : 'Missing map')}
                  </span>
                  <LinkTextarea rolls={false} rows={1} value={door.label} onValue={(label) => patch({ label })} placeholder="Entrance name" />
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" onClick={() => edit('entrance')}>Entrance</Button>
                    <Button size="sm" onClick={() => edit('arrival')}>Map &amp; arrival</Button>
                    <Button size="sm" onClick={() => edit('exit')}>Exit spot</Button>
                  </div>
                  {!outside?.valid(entrance) && <span className="text-[11px] text-alert">Move entrance to open ground.</span>}
                  {!outside?.valid(exit) && <span className="text-[11px] text-alert">Move exit to open ground.</span>}
                  {!target ? (
                    <span className="text-[11px] text-alert">Missing destination · {door.destination} · {door.destinationLayer}</span>
                  ) : (
                    !target.valid(door.arrival) && <span className="text-[11px] text-alert">Move arrival to open ground.</span>
                  )}
                  <div className="flex flex-wrap gap-1">
                    <Button size="sm" variant="secondary" disabled={!target || !!draft} onClick={() => openMap(door.destination, key)}>
                      Open interior map
                    </Button>
                    <Button size="sm" variant="ghost" disabled={!index} onClick={() => move(index - 1)}>Up</Button>
                    <Button size="sm" variant="ghost" disabled={index === entry.doors.length - 1} onClick={() => move(index + 1)}>Down</Button>
                    <Button size="sm" variant="ghost" onClick={() => setDraft({ ...entry, doors: entry.doors.filter((d) => d !== door) })}>
                      Remove
                    </Button>
                  </div>
                </div>
              )
            })}
          {!tool && (
            <>
              {hasChildren && <span className="text-[11px] text-dim">Reassign mapped children before unbinding.</span>}
              {missingChild.map((id) => (
                <span key={id} className="text-[11px] text-alert">Keep a destination for {String(places[id]?.Name ?? id)}</span>
              ))}
              {entry.doors.some((d) => !d.label.trim()) && <span className="text-[11px] text-alert">Name each entrance.</span>}
              <div className="flex flex-wrap gap-1">
                {draft && (
                  <Button size="sm" variant="primary" disabled={invalid} onClick={() => void save(entry)}>
                    {hasDoors ? 'Apply doors' : 'Save entrance'}
                  </Button>
                )}
                {draft && (
                  <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                    Discard
                  </Button>
                )}
                <Button size="sm" variant="ghost" disabled={hasChildren} onClick={() => void save(null)}>
                  Unbind Place
                </Button>
              </div>
            </>
          )}
        </>
      )}
      {failure && <span role="alert" className="text-[11px] text-alert">{failure}</span>}
    </fieldset>
  )
}

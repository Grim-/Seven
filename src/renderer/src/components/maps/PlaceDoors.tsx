import { useMemo, useState } from 'react'
import { InteractionPoint } from '@shared/game/components/InteractionPoint'
import { enterLabel, parentOf, type PlaceDoor, type PlaceEntrance } from '@shared/game/geography'
import { mapInPlay, objectCenter, placeContext, type Flags, type MapData, type ObjectLayerData, type WorldMapUse } from '@shared/maps'
import type { Point } from '@shared/shapes'
import { failed } from '../../lib/notify'
import { LinkTextarea } from '../data/LinkTextarea'
import { BrowsePick, Button, Toggle } from '../ui'
import { EntrancePointPicker, pointPreview, type ShowEntranceCanvas } from './EntrancePointPicker'
import { CollisionFootprintEditor } from './CollisionFootprintEditor'

const absolute = (p: Point, center: Point) => ({ x: p.x + center.x, y: p.y + center.y })
const relative = (p: Point, center: Point) => ({ x: p.x - center.x, y: p.y - center.y })

interface Placement {
  step: 'entrance' | 'arrival' | 'exit'
  editing?: PlaceDoor
  entrance?: Point
  destination?: string
  arrival?: Point
  exit?: Point
}

interface Props {
  showCanvas: ShowEntranceCanvas
  map: MapData
  use: WorldMapUse
  uses: WorldMapUse[]
  inside: string | null
  flags: Flags
  locked: boolean
  object: ObjectLayerData
  places: Record<string, Record<string, unknown>>
  change: (key: string, entry: PlaceEntrance | null) => Promise<void>
  onChangeObject?: (next: ObjectLayerData) => void
  openMap: (id: string, parent: string) => void
}

export function PlaceDoors({ showCanvas, map, use, uses, inside, object, places, change, onChangeObject, locked, flags, openMap }: Props) {
  const bound = Object.keys(use.entrances ?? {}).find(id => use.entrances?.[id].object === object.id)
  const [selected, setSelected] = useState('')
  const key = bound ?? selected
  const original = use.entrances?.[key]
  const [draft, setDraft] = useState<PlaceEntrance | null>(null)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')
  const entry = draft ?? original ?? { object: object.id, unwalkable: true, doors: [] }
  const center = objectCenter(object, map.layers)
  const name = String(places[key]?.Name ?? key)
  const available = Object.keys(places).filter(id => parentOf(places, id) === inside && !uses.some(u => u.entrances?.[id]))
  const [tool, setTool] = useState<Placement | null>(null)
  const destinations = new Set(entry.doors.map(d => d.destination))
  const missingChild = uses.flatMap(u => Object.keys(u.entrances ?? {}).filter(id =>
    parentOf(places, id) === key && !destinations.has(u.map)))
  const hasChildren = uses.some(u => Object.keys(u.entrances ?? {}).some(id => parentOf(places, id) === key))
  const candidate = useMemo(() => {
    if (!bound || !original || original.unwalkable === entry.unwalkable) return use
    return { ...use, entrances: { ...use.entrances, [bound]: { ...original, unwalkable: entry.unwalkable } } }
  }, [bound, original, use, entry.unwalkable])
  const preview = (u: WorldMapUse, parent: string | null) => {
    const liveUse = u.map === map.id ? { ...u, instance: map } : u
    return pointPreview(mapInPlay(placeContext(liveUse, places, parent, flags), liveUse, flags, () => ({})))
  }
  const hasDoors = entry.doors.length > 0
  const needsOutside = hasDoors || !!tool
  const outside = useMemo(() => needsOutside ? preview(candidate, inside) : undefined, [needsOutside, candidate, map, inside, places, flags])
  const targets = useMemo(() => new Map(uses.filter(u => destinations.has(u.map)).map(u =>
    [u.map, preview(u.map === map.id ? candidate : u, key)])), [uses, candidate, key, places, flags, JSON.stringify([...destinations])])
  const destination = tool?.destination
  const currentTarget = targets.get(destination ?? '')
  const interior = useMemo(() => {
    if (!destination || currentTarget) return currentTarget
    const target = uses.find(u => u.map === destination)
    return target && preview(target.map === map.id ? candidate : target, key)
  }, [destination, currentTarget, uses, candidate, map.id, key, places, flags])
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
          returnOffset: relative(exit, center), destination, arrival
        }
        setDraft({ ...entry, doors: [...entry.doors, door] })
      }
      close()
    }
    if (step === 'arrival') {
      const maps = (
        <BrowsePick
          value={destination ?? null}
          placeholder="Choose destination map"
          clearable={false}
          options={uses.map((u) => ({
            value: u.map,
            label: u.instance.name || u.map,
            detail: u.map,
            group: 'World Maps'
          }))}
          onChange={(nextMap) => nextMap && setTool({ ...tool, destination: nextMap, arrival: undefined })}
        />
      )
      if (!interior) return <div className="flex flex-col gap-2 text-alert"><span>Destination unavailable.</span>{maps}<Button onClick={close}>Cancel</Button></div>
      return <EntrancePointPicker key={step} show={showCanvas} label={editing ? 'Move arrival' : '2/3 · Choose a map and place arrival'}
        maps={maps} preview={interior} point={arrival}
        change={p => setTool({ ...tool, arrival: p })}
        close={close} back={editing ? undefined : () => setTool({ ...tool, step: 'entrance' })}
        action={editing ? 'Use arrival' : 'Place exit'}
        confirm={() => {
          if (!arrival || !destination || !interior?.valid(arrival)) return
          if (editing) finish({ destination, arrival })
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
    !outside.valid(absolute(door.returnOffset, center)) || !targets.get(door.destination)?.valid(door.arrival))
  return (
    <fieldset className="flex min-w-0 flex-col gap-2 text-sm" disabled={locked || saving}>
      {bound ? <strong>{name}</strong> : <BrowsePick value={selected || null} placeholder="Choose a Place"
        options={available.map(id => ({ value: id, label: String(places[id].Name || id), group: 'Unbound Places' }))}
        onChange={id => { setSelected(id ?? ''); setDraft(null) }} />}
      {selected && !bound && <Button size="sm" onClick={() => void save({ object: object.id, unwalkable: true, doors: [] })}>
        Bind Place
      </Button>}
      {bound && <>
        <Toggle label="Unwalkable" checked={entry.unwalkable} onChange={unwalkable => setDraft({ ...entry, unwalkable })} />
        {entry.unwalkable && onChangeObject && (
          <CollisionFootprintEditor
            object={object}
            onChange={(collisionBox) => onChangeObject({ ...object, collisionBox })}
          />
        )}
        <Button size="sm" onClick={() => setTool({ step: 'entrance' })}>Place entrance and exit</Button>
        {placement()}
        {!tool && entry.doors.map((door, index) => {
          const target = targets.get(door.destination)
          const patch = (values: Partial<PlaceDoor>) => setDraft({ ...entry, doors: entry.doors.map(d => d.id === door.id ? { ...d, ...values } : d) })
          const entrance = absolute(door.approach, center)
          const exit = absolute(door.returnOffset, center)
          const edit = (step: Placement['step']) => setTool({
            step, editing: door, entrance, exit,
            destination: target ? door.destination : map.id, arrival: target ? door.arrival : undefined
          })
          const move = (to: number) => {
            const doors = [...entry.doors]
            doors.splice(index, 1)
            doors.splice(to, 0, door)
            setDraft({ ...entry, doors })
          }
          return <div key={door.id} className="flex flex-col gap-2 border-t border-line pt-2">
            <span className="text-accent">{enterLabel(name, door, target?.map.name ?? 'Missing map')}</span>
            <LinkTextarea rolls={false} rows={1} value={door.label} onValue={label => patch({ label })} placeholder="Entrance name" />
            <div className="flex flex-wrap gap-1">
              <Button size="sm" onClick={() => edit('entrance')}>Move entrance</Button>
              <Button size="sm" onClick={() => edit('arrival')}>Destination and arrival</Button>
              <Button size="sm" onClick={() => edit('exit')}>Move exit</Button>
            </div>
            {!outside?.valid(entrance) && <span className="text-alert">Move entrance to open ground.</span>}
            {!outside?.valid(exit) && <span className="text-alert">Move exit to open ground.</span>}
            {!target ? <span className="text-alert">Missing destination · {door.destination}</span> :
              !target.valid(door.arrival) && <span className="text-alert">Move arrival to open ground.</span>}
            <div className="flex flex-wrap gap-1">
              <Button size="sm" disabled={!target || !!draft} onClick={() => openMap(door.destination, key)}>Edit interior</Button>
              <Button size="sm" disabled={!index} onClick={() => move(index - 1)}>Up</Button>
              <Button size="sm" disabled={index === entry.doors.length - 1} onClick={() => move(index + 1)}>Down</Button>
              <Button size="sm" variant="ghost" onClick={() => setDraft({ ...entry, doors: entry.doors.filter(d => d !== door) })}>Remove</Button>
            </div>
          </div>
        })}
        {!tool && <>
        {hasChildren && <span className="text-xs text-dim">Reassign mapped children before unbinding.</span>}
        {missingChild.map(id => <span key={id} className="text-alert">Keep a destination for {String(places[id]?.Name ?? id)}</span>)}
        {entry.doors.some(d => !d.label.trim()) && <span className="text-alert">Name each entrance.</span>}
        <div className="flex flex-wrap gap-1">
          <Button size="sm" disabled={!draft || invalid} onClick={() => void save(entry)}>{hasDoors ? 'Apply entrances' : 'Save Place'}</Button>
          {draft && <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>Discard edits</Button>}
          {bound && <Button size="sm" variant="ghost" disabled={hasChildren} onClick={() => void save(null)}>Unbind Place</Button>}
        </div>
        </>}
      </>}
      {failure && <span role="alert" className="text-alert">{failure}</span>}
    </fieldset>
  )
}

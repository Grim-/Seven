import { mapPoint } from '@shared/game/core/params'
import { mapArea } from '@shared/maps'
import { engine } from '../../../lib/ipc'
import { useLive } from '../../../lib/useLive'
import { Input, Select } from '../../ui'
import { registerParamEditor, type ParamEditorProps } from './registry'

function MapPointParam({ value, onChange }: ParamEditorProps) {
  const maps = useLive(() => engine('maps.list'), 'maps.changed') ?? []
  const point = mapPoint(value)
  const id = point?.map ?? ''
  const map = maps.find(m => m.id === id)
  const data = useLive(() => id ? engine('maps.get', { id }) : Promise.resolve(null), 'maps.changed', [id])
  const area = data?.id === id ? mapArea(data) : map?.size
  const spawns = useLive(() => id ? engine('maps.spawns', { id }) : Promise.resolve([]), ['worlds.changed', 'maps.changed'], [id])
  return <div className="flex flex-wrap items-center gap-2">
    <Select className="w-48" value={id} options={[{ value: '', label: 'Choose map…' }, ...maps.map(m => ({ value: m.id, label: m.name }))]}
      onChange={key => {
        const selected = maps.find(m => m.id === key)
        onChange(selected ? { map: key, at: { x: selected.size.w / 2, y: selected.size.h / 2 } } : null)
      }} />
    {point && area && <>
      <Select className="w-48" value={String(spawns?.findIndex(s => s.place === point.place && s.at.x === point.at.x && s.at.y === point.at.y) ?? -1)}
        options={[{ value: '-1', label: 'Custom point' }, ...(spawns ?? []).map((s, i) => ({ value: String(i), label: s.place + ' · ' + s.world }))]}
        onChange={key => {
          const spawn = spawns?.[Number(key)]
          onChange({ map: id, at: spawn?.at ?? point.at, place: spawn?.place })
        }} />
      {(['x', 'y'] as const).map(axis => <label key={axis} className="flex items-center gap-1 text-dim">{axis}
        <Input className="w-20" type="number" min={0} max={axis === 'x' ? area.w : area.h} value={point.at[axis]}
          onChange={e => onChange({ map: id, at: { ...point.at, [axis]: Number(e.target.value) } })} />
      </label>)}
    </>}
  </div>
}

registerParamEditor('mapPoint', { Editor: MapPointParam, wide: true })
